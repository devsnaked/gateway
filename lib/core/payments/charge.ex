defmodule Core.Payments.Charge do
  @moduledoc """
  Cobrança Pix (cash-in) via QR Code dinâmico.

  Ciclo: `:pending` (QR emitido) → `:paid` (Pix recebido) ou `:expired`;
  `:failed` quando o provedor recusa a emissão; `:refunded` após devolução.
  O `txid` é gerado pelo gateway e é a chave de conciliação com o provedor.
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Payments,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer],
    extensions: [AshOban]

  alias Core.Authz.Checks.{Can, CanAccess}

  postgres do
    table "charges"
    repo Core.Repo

    references do
      reference :merchant, on_delete: :restrict
      reference :provider, on_delete: :restrict
    end
  end

  oban do
    triggers do
      trigger :expire do
        action :check_expiration
        queue :payments
        where expr(status == :pending and expires_at < now())
        scheduler_cron "* * * * *"
        max_attempts 3
        worker_module_name Core.Payments.Charge.AshOban.Worker.Expire
        scheduler_module_name Core.Payments.Charge.AshOban.Scheduler.Expire
      end
    end
  end

  actions do
    defaults [:read]

    create :create do
      primary? true

      accept [
        :amount_cents,
        :description,
        :external_id,
        :payer,
        :expires_in_seconds,
        :mode,
        :merchant_id
      ]

      change Core.Authz.Changes.ScopeToActorMerchant
      change Core.Payments.Changes.SetMode
      change Core.Payments.Changes.GenerateTxid
      change {Core.Payments.Changes.RouteProvider, method: :pix_in}
      change Core.Payments.Changes.RegisterChargeWithProvider
      validate Core.Payments.Validations.Payer
    end

    read :by_txid do
      argument :txid, :string, allow_nil?: false
      get? true
      filter expr(txid == ^arg(:txid))
    end

    read :by_end_to_end_id do
      argument :end_to_end_id, :string, allow_nil?: false
      get? true
      filter expr(end_to_end_id == ^arg(:end_to_end_id))
    end

    update :registered do
      description "QR emitido pelo provedor (interno)."
      accept [:pix_copy_paste, :expires_at]
      validate attribute_equals(:status, :pending)
      change {Core.Webhooks.Changes.PublishStatusChange, event: "charge.created"}
    end

    update :mark_failed do
      description "O provedor recusou a emissão (interno)."
      accept [:failure_reason]
      validate attribute_equals(:status, :pending)
      change set_attribute(:status, :failed)
      change Core.Webhooks.Changes.PublishStatusChange
    end

    update :mark_paid do
      description "Pix recebido (interno: webhook ou consulta ao provedor)."
      accept [:paid_amount_cents, :end_to_end_id, :payer_info]
      validate attribute_in(:status, [:pending, :expired])
      change set_attribute(:status, :paid)
      change set_attribute(:paid_at, &DateTime.utc_now/0)
      change Core.Webhooks.Changes.PublishStatusChange
    end

    update :mark_refunded do
      description "Pix recebido foi devolvido ao pagador (interno)."
      accept []
      validate attribute_equals(:status, :paid)
      change set_attribute(:status, :refunded)
      change set_attribute(:refunded_at, &DateTime.utc_now/0)
      change Core.Webhooks.Changes.PublishStatusChange
    end

    update :check_expiration do
      description "Cobrança vencida: confirma no provedor se foi paga antes de expirar (AshOban)."
      require_atomic? false
      accept []
      validate attribute_equals(:status, :pending)
      change Core.Payments.Changes.CheckChargeExpiration
      change Core.Webhooks.Changes.PublishStatusChange
    end
  end

  policies do
    bypass AshOban.Checks.AshObanInteraction do
      authorize_if always()
    end

    policy action_type(:read) do
      authorize_if {CanAccess, permission: "charges.read"}
    end

    policy action(:create) do
      authorize_if {Can, permission: "charges.create"}
    end

    # transições só por código interno (authorize?: false) ou AshOban
    policy action([:registered, :mark_failed, :mark_paid, :mark_refunded, :check_expiration]) do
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

    attribute :txid, :string do
      allow_nil? false
      public? true
      writable? false
    end

    attribute :amount_cents, :integer do
      allow_nil? false
      public? true
      constraints min: 1, max: 100_000_000_00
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

    attribute :payer, :map do
      description "Pagador esperado: name, document, email (opcional)."
      public? true
    end

    attribute :expires_in_seconds, :integer do
      allow_nil? false
      public? true
      default 3600
      constraints min: 60, max: 604_800
    end

    attribute :expires_at, :utc_datetime_usec, public?: true

    attribute :status, :atom do
      allow_nil? false
      public? true
      default :pending
      writable? false
      constraints one_of: [:pending, :paid, :expired, :failed, :refunded]
    end

    attribute :pix_copy_paste, :string, public?: true
    attribute :end_to_end_id, :string, public?: true
    attribute :paid_amount_cents, :integer, public?: true
    attribute :payer_info, :map, public?: true, description: "Quem pagou, segundo o provedor."
    attribute :paid_at, :utc_datetime_usec, public?: true, writable?: false
    attribute :refunded_at, :utc_datetime_usec, public?: true, writable?: false
    attribute :failure_reason, :string, public?: true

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
    identity :unique_txid, [:txid]
    identity :unique_external_id, [:merchant_id, :external_id]
  end
end
