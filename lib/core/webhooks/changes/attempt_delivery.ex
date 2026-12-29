defmodule Core.Webhooks.Changes.AttemptDelivery do
  @moduledoc """
  Faz uma tentativa de entrega e registra o resultado: entregue, reagendada
  com backoff, ou falha definitiva (limite de tentativas ou endpoint
  desativado). A ação nunca falha por erro do destino; o reagendamento é
  feito pelo `next_attempt_at`.
  """
  use Ash.Resource.Change

  alias Core.Webhooks.Delivery

  @impl true
  def change(changeset, _opts, _context) do
    Ash.Changeset.before_action(changeset, fn changeset ->
      delivery = changeset.data
      attempts = delivery.attempts + 1
      now = DateTime.utc_now()

      result =
        case Ash.get(Core.Webhooks.WebhookEndpoint, delivery.webhook_endpoint_id,
               authorize?: false,
               load: [:secret],
               error?: false
             ) do
          {:ok, %{active: true} = endpoint} ->
            Delivery.send(endpoint.url, endpoint.secret, Jason.encode!(delivery.payload), %{
              "x-gateway-event" => delivery.event_type,
              "x-gateway-event-id" => delivery.event_id,
              "x-gateway-delivery" => delivery.id
            })

          _ ->
            {:disabled, "endpoint disabled or removed"}
        end

      changes =
        case result do
          {:ok, status} ->
            %{status: :delivered, response_status: status, delivered_at: now, last_error: nil}

          {:disabled, reason} ->
            %{status: :failed, last_error: reason}

          {:error, status, reason} ->
            case attempts < Delivery.max_attempts() && Delivery.backoff(attempts) do
              seconds when is_integer(seconds) ->
                %{
                  response_status: status,
                  last_error: reason,
                  next_attempt_at: DateTime.add(now, seconds)
                }

              _ ->
                %{status: :failed, response_status: status, last_error: reason}
            end
        end

      Enum.reduce(
        Map.merge(%{attempts: attempts, last_attempt_at: now}, changes),
        changeset,
        fn {key, value}, cs ->
          Ash.Changeset.force_change_attribute(cs, key, value)
        end
      )
    end)
  end
end
