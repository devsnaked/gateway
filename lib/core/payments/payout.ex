defmodule Core.Payments.Payout do
  @moduledoc """
  Pagamento Pix por chave (cash-out), em dois passos no provedor.

  Ciclo: `:created` → `:authorized` (intenção criada no provedor, nada saiu)
  → `:processing` (confirmada; o dinheiro está saindo) → `:completed` ou
  `:failed`. `:returned` quando o recebedor devolve o Pix.

  O id do pagamento é enviado ao provedor como `external_id` e chave de
  idempotência: repetir a chamada no provedor nunca paga duas vezes.
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Payments,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer],
    extensions: [AshOban]

  alias Core.Authz.Checks.{Can, CanAccess}

  postgres do
    table "payouts"
    repo Core.Repo

    references do
      reference :merchant, on_delete: :restrict
      reference :provider, on_delete: :restrict
    end
  end

  oban do
    triggers do
      # disparado na hora após a autorização; o cron é rede de segurança
      trigger :confirm do
        action :confirm
        queue :payments
        where expr(status == :authorized)
        scheduler_cron "* * * * *"
        max_attempts 5
        on_error :mark_failed_after_retries
        worker_module_name Core.Payments.Payout.AshOban.Worker.Confirm
        scheduler_module_name Core.Payments.Payout.AshOban.Scheduler.Confirm
      end

      trigger :sync do
        action :sync
        queue :payments
        where expr(status == :processing and updated_at < ago(2, :minute))
        scheduler_cron "*/2 * * * *"
        max_attempts 3
        worker_module_name Core.Payments.Payout.AshOban.Worker.Sync
        scheduler_module_name Core.Payments.Payout.AshOban.Scheduler.Sync
      end
    end
  end

  actions do
    defaults [:read]

    create :create do
      primary? true
      accept [:amount_cents, :key_type, :key, :description, :external_id, :mode, :merchant_id]
      change Core.Authz.Changes.ScopeToActorMerchant
      change Core.Payments.Changes.SetMode
      change Core.Payments.Changes.NormalizePixKey
      change {Core.Payments.Changes.RouteProvider, method: :pix_out}
      change Core.Payments.Changes.AuthorizePayoutWithProvider
      validate Core.Payments.Validations.PixKey
    end

    read :by_provider_ref do
      argument :provider_ref, :string, allow_nil?: false
      get? true
      filter expr(provider_ref == ^arg(:provider_ref))
    end

    update :authorized do
      description "Intenção criada no provedor (interno)."
      accept [:provider_ref, :fee_cents, :receiver, :end_to_end_id]
      validate attribute_equals(:status, :created)
      change set_attribute(:status, :authorized)
    end

    update :confirm do
      description "Confirma a intenção no provedor: o dinheiro começa a sair (AshOban)."
      require_atomic? false
      accept []
      validate attribute_equals(:status, :authorized)
      change Core.Payments.Changes.ConfirmPayout
      change Core.Webhooks.Changes.PublishStatusChange
    end

    update :sync do
      description "Consulta o provedor para pagamentos em processamento sem webhook (AshOban)."
      require_atomic? false
      accept []
      validate attribute_equals(:status, :processing)
      change Core.Payments.Changes.SyncPayout
      change Core.Webhooks.Changes.PublishStatusChange
    end

    update :mark_completed do
      description "Pix liquidado (interno: webhook)."
      accept [:end_to_end_id]
      validate attribute_in(:status, [:authorized, :processing])
      change set_attribute(:status, :completed)
      change set_attribute(:completed_at, &DateTime.utc_now/0)
      change Core.Webhooks.Changes.PublishStatusChange
    end

    update :mark_failed do
      description "Pagamento não concluído (interno)."
      accept [:failure_code, :failure_reason]
      validate attribute_in(:status, [:created, :authorized, :processing])
      change set_attribute(:status, :failed)
      change Core.Webhooks.Changes.PublishStatusChange
    end

    update :mark_failed_after_retries do
      description "Confirmação esgotou as tentativas (AshOban on_error)."
      accept []
      change set_attribute(:status, :failed)
      change set_attribute(:failure_reason, "confirmation failed after retries")
      change Core.Webhooks.Changes.PublishStatusChange
    end

    update :mark_returned do
      description "O recebedor devolveu o Pix (interno: webhook)."
      accept []
      validate attribute_equals(:status, :completed)
      change set_attribute(:status, :returned)
      change Core.Webhooks.Changes.PublishStatusChange
    end
  end

  policies do
    bypass AshOban.Checks.AshObanInteraction do
      authorize_if always()
    end

    policy action_type(:read) do
      authorize_if {CanAccess, permission: "payouts.read"}
    end

    policy action(:create) do
      authorize_if {Can, permission: "payouts.create"}
    end

    policy action([
             :authorized,
             :confirm,
             :sync,
             :mark_completed,
             :mark_failed,
             :mark_failed_after_retries,
             :mark_returned
           ]) do
      forbid_if always()
    end
  end

  attributes do
    uuid_primary_key :id

    attribute :mode, :atom do
      allow_nil? false
      public? true
      constraints one_of: [:live, :test]
    end

    attribute :amount_cents, :integer do
      allow_nil? false
      public? true
      constraints min: 1, max: 100_000_000_00
    end

    attribute :key_type, :atom do
      allow_nil? false
      public? true
      constraints one_of: [:cpf, :cnpj, :email, :phone, :evp]
    end

    attribute :key, :string do
      allow_nil? false
      public? true
      constraints max_length: 77
    end

    attribute :description, :string do
      public? true
      constraints max_length: 140
    end

    attribute :external_id, :string do
      description "Referência do cliente; única por cliente (idempotência)."
      public? true
      constraints max_length: 100
    end

    attribute :status, :atom do
      allow_nil? false
      public? true
      default :created
      writable? false
      constraints one_of: [:created, :authorized, :processing, :completed, :failed, :returned]
    end

    attribute :provider_ref, :string, description: "Id da intenção no provedor."
    attribute :end_to_end_id, :string, public?: true
    attribute :fee_cents, :integer, public?: true
    attribute :receiver, :map, public?: true, description: "Titular da chave, segundo o provedor."
    attribute :failure_code, :string, public?: true
    attribute :failure_reason, :string, public?: true
    attribute :completed_at, :utc_datetime_usec, public?: true, writable?: false

    timestamps()
  end

  relationships do
    belongs_to :merchant, Core.Merchants.Merchant do
      allow_nil? false
      public? true
    end

    belongs_to :provider, Core.Providers.Provider do
      allow_nil? false
    end
  end

  identities do
    identity :unique_external_id, [:merchant_id, :external_id]
  end
end
