defmodule Web.Serializers.Integration do
  @moduledoc """
  Chaves de API, endpoints e entregas de webhook para o painel.

  Nunca expõe segredos: da chave só o prefixo, do endpoint nem o secret
  cifrado. O nome do cliente e a URL do endpoint vêm de uma carga interna
  (quem pode ver o registro pode ver de quem ele é).
  """

  @spec api_keys([struct()]) :: [map()]
  def api_keys(keys) do
    keys
    |> Ash.load!(:merchant, authorize?: false)
    |> Enum.map(fn key ->
      %{
        id: key.id,
        name: key.name,
        prefix: key.prefix,
        mode: key.mode,
        permissions: key.permissions,
        last_used_at: key.last_used_at,
        revoked_at: key.revoked_at,
        created_at: key.inserted_at,
        merchant: merchant(key.merchant)
      }
    end)
  end

  @spec endpoints([struct()]) :: [map()]
  def endpoints(endpoints) do
    endpoints
    |> Ash.load!(:merchant, authorize?: false)
    |> Enum.map(fn endpoint ->
      %{
        id: endpoint.id,
        url: endpoint.url,
        events: endpoint.events,
        description: endpoint.description,
        active: endpoint.active,
        created_at: endpoint.inserted_at,
        merchant: merchant(endpoint.merchant)
      }
    end)
  end

  @spec deliveries([struct()]) :: [map()]
  def deliveries(deliveries) do
    deliveries
    |> Ash.load!([:merchant, :webhook_endpoint], authorize?: false)
    |> Enum.map(fn delivery ->
      %{
        id: delivery.id,
        event_id: delivery.event_id,
        event_type: delivery.event_type,
        status: delivery.status,
        attempts: delivery.attempts,
        last_error: delivery.last_error,
        response_status: delivery.response_status,
        next_attempt_at: delivery.next_attempt_at,
        last_attempt_at: delivery.last_attempt_at,
        delivered_at: delivery.delivered_at,
        created_at: delivery.inserted_at,
        endpoint: %{id: delivery.webhook_endpoint.id, url: delivery.webhook_endpoint.url},
        merchant: merchant(delivery.merchant)
      }
    end)
  end

  defp merchant(merchant), do: %{id: merchant.id, name: merchant.name}
end
