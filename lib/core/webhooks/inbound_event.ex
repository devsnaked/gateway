defmodule Core.Webhooks.InboundEvent do
  @moduledoc """
  Webhook recebido de um provedor, já validado e normalizado
  (`Core.Providers.Event`), guardado com o payload bruto para auditoria.

  A mesma notificação pode chegar várias vezes: (provedor, `dedup_key`) é
  único e repetições são descartadas na gravação. O processamento roda no
  AshOban (`:process`), fora da requisição do provedor.
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Webhooks,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer],
    extensions: [AshOban]

  alias Core.Authz.Checks.Can

  postgres do
    table "inbound_events"
    repo Core.Repo

    references do
      reference :provider, on_delete: :delete
    end
  end

  oban do
    triggers do
      trigger :process do
        action :process
        queue :webhooks
        where expr(status == :pending)
        scheduler_cron "* * * * *"
        max_attempts 5
        on_error :mark_failed
        worker_module_name Core.Webhooks.InboundEvent.AshOban.Worker.Process
        scheduler_module_name Core.Webhooks.InboundEvent.AshOban.Scheduler.Process
      end
    end
  end

  actions do
    defaults [:read]

    create :receive do
      description "Grava o evento; repetição do mesmo (provedor, dedup_key) é ignorada."

      accept [
        :provider_id,
        :event_type,
        :dedup_key,
        :reference,
        :amount_cents,
        :payer,
        :error_code,
        :error_message,
        :occurred_at,
        :payload
      ]

      upsert? true
      upsert_identity :unique_dedup
      upsert_fields []
    end

    update :process do
      require_atomic? false
      accept []
      validate attribute_equals(:status, :pending)
      change Core.Webhooks.Changes.ApplyInboundEvent
    end

    update :mark_failed do
      accept []
      change set_attribute(:status, :failed)
    end
  end

  policies do
    bypass AshOban.Checks.AshObanInteraction do
      authorize_if always()
    end

    policy action_type(:read) do
      authorize_if {Can, permission: "providers.read", scope: :platform}
    end

    policy action([:receive, :process, :mark_failed]) do
      forbid_if always()
    end
  end

  attributes do
    uuid_primary_key :id

    attribute :event_type, :atom do
      allow_nil? false
      public? true

      constraints one_of: [
                    :charge_paid,
                    :charge_refunded,
                    :payout_completed,
                    :payout_failed,
                    :payout_refunded,
                    :ignored
                  ]
    end

    attribute :dedup_key, :string, allow_nil?: false, public?: true
    attribute :reference, :map, allow_nil?: false, default: %{}, public?: true
    attribute :amount_cents, :integer, public?: true
    attribute :payer, :map, public?: true
    attribute :error_code, :string, public?: true
    attribute :error_message, :string, public?: true
    attribute :occurred_at, :utc_datetime_usec, public?: true
    attribute :payload, :map, allow_nil?: false, public?: true

    attribute :status, :atom do
      allow_nil? false
      public? true
      default :pending
      writable? false
      constraints one_of: [:pending, :processed, :ignored, :failed]
    end

    attribute :result, :string do
      description "O que o processamento fez (ou por que ignorou)."
      public? true
      writable? false
    end

    attribute :processed_at, :utc_datetime_usec, public?: true, writable?: false

    timestamps()
  end

  relationships do
    belongs_to :provider, Core.Providers.Provider do
      allow_nil? false
      public? true
    end
  end

  identities do
    identity :unique_dedup, [:provider_id, :dedup_key]
  end
end
