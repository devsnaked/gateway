defmodule Core.Webhooks.WebhookDelivery do
  @moduledoc """
  Entrega de um evento do gateway a um endpoint do cliente.

  A primeira tentativa é imediata; falhas são reagendadas com backoff
  (`Core.Webhooks.Delivery.backoff/1`) até o limite de tentativas, quando a
  entrega fica `:failed`. O cliente pode pedir reenvio (`:redeliver`).
  O corpo (`payload`) é fixo entre tentativas; a assinatura usa um timestamp
  novo a cada envio.
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Webhooks,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer],
    extensions: [AshOban]

  alias Core.Authz.Checks.CanAccess

  postgres do
    table "webhook_deliveries"
    repo Core.Repo

    references do
      reference :merchant, on_delete: :delete
      reference :webhook_endpoint, on_delete: :delete
    end
  end

  oban do
    triggers do
      trigger :deliver do
        action :deliver
        queue :webhooks
        where expr(status == :pending and next_attempt_at <= now())
        scheduler_cron "* * * * *"
        max_attempts 1
        worker_module_name Core.Webhooks.WebhookDelivery.AshOban.Worker.Deliver
        scheduler_module_name Core.Webhooks.WebhookDelivery.AshOban.Scheduler.Deliver
      end
    end
  end

  actions do
    defaults [:read]

    create :publish do
      accept [:merchant_id, :webhook_endpoint_id, :event_id, :event_type, :payload]
      change set_attribute(:next_attempt_at, &DateTime.utc_now/0)
    end

    update :deliver do
      description "Uma tentativa de entrega (AshOban); sempre registra o resultado."
      require_atomic? false
      accept []
      validate attribute_equals(:status, :pending)
      change Core.Webhooks.Changes.AttemptDelivery
    end

    update :redeliver do
      description "Reenvio manual pelo cliente: nova tentativa imediata."
      require_atomic? false
      accept []
      change set_attribute(:status, :pending)
      change set_attribute(:next_attempt_at, &DateTime.utc_now/0)

      change after_action(fn _changeset, delivery, _context ->
               AshOban.run_trigger(delivery, :deliver)
               {:ok, delivery}
             end)
    end
  end

  policies do
    bypass AshOban.Checks.AshObanInteraction do
      authorize_if always()
    end

    policy action_type(:read) do
      authorize_if {CanAccess, permission: "webhooks.read"}
    end

    policy action(:redeliver) do
      authorize_if {CanAccess, permission: "webhooks.manage"}
    end

    policy action([:publish, :deliver]) do
      forbid_if always()
    end
  end

  attributes do
    uuid_primary_key :id

    attribute :event_id, :uuid do
      description "Id do evento (o mesmo em todas as entregas dele); use para deduplicar."
      allow_nil? false
      public? true
    end

    attribute :event_type, :string, allow_nil?: false, public?: true
    attribute :payload, :map, allow_nil?: false, public?: true

    attribute :status, :atom do
      allow_nil? false
      public? true
      default :pending
      writable? false
      constraints one_of: [:pending, :delivered, :failed]
    end

    attribute :attempts, :integer, allow_nil?: false, default: 0, public?: true, writable?: false
    attribute :next_attempt_at, :utc_datetime_usec, public?: true, writable?: false
    attribute :last_attempt_at, :utc_datetime_usec, public?: true, writable?: false
    attribute :response_status, :integer, public?: true, writable?: false
    attribute :last_error, :string, public?: true, writable?: false
    attribute :delivered_at, :utc_datetime_usec, public?: true, writable?: false

    timestamps()
  end

  relationships do
    belongs_to :merchant, Core.Merchants.Merchant do
      allow_nil? false
      public? true
    end

    belongs_to :webhook_endpoint, Core.Webhooks.WebhookEndpoint do
      allow_nil? false
      public? true
    end
  end
end
