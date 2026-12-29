defmodule Core.Webhooks do
  @moduledoc """
  Webhooks nos dois sentidos: endpoints e entregas para os clientes
  (`publish/3`) e eventos recebidos dos provedores (`Core.Webhooks.Inbound`).
  """
  use Ash.Domain,
    otp_app: :gateway

  require Ash.Query

  alias Core.Webhooks.{WebhookDelivery, WebhookEndpoint}

  resources do
    resource Core.Webhooks.WebhookEndpoint do
      define :list_webhook_endpoints, action: :read
      define :get_webhook_endpoint, action: :read, get_by: [:id]
      define :create_webhook_endpoint, action: :create
      define :update_webhook_endpoint, action: :update
      define :rotate_webhook_secret, action: :rotate_secret
      define :destroy_webhook_endpoint, action: :destroy
    end

    resource Core.Webhooks.WebhookDelivery do
      define :list_webhook_deliveries, action: :read
      define :redeliver_webhook, action: :redeliver
    end

    resource Core.Webhooks.InboundEvent do
      define :list_inbound_events, action: :read
    end
  end

  @doc """
  Publica um evento do gateway para o cliente: uma entrega por endpoint ativo
  inscrito no tipo, todas com o mesmo `event_id`, com primeira tentativa
  imediata. Devolve as entregas criadas.
  """
  @spec publish(Ecto.UUID.t(), String.t(), map()) :: [WebhookDelivery.t()]
  def publish(merchant_id, event_type, data) do
    event_id = Ecto.UUID.generate()

    payload = %{
      id: event_id,
      type: event_type,
      created_at: DateTime.utc_now(),
      data: data
    }

    WebhookEndpoint
    |> Ash.Query.filter(merchant_id == ^merchant_id and active == true and ^event_type in events)
    |> Ash.read!(authorize?: false)
    |> Enum.map(fn endpoint ->
      delivery =
        WebhookDelivery
        |> Ash.Changeset.for_create(
          :publish,
          %{
            merchant_id: merchant_id,
            webhook_endpoint_id: endpoint.id,
            event_id: event_id,
            event_type: event_type,
            payload: payload
          },
          authorize?: false
        )
        |> Ash.create!()

      AshOban.run_trigger(delivery, :deliver)
      delivery
    end)
  end
end
