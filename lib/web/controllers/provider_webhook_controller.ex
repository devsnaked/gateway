defmodule Web.ProviderWebhookController do
  @moduledoc """
  Recebe webhooks dos provedores: valida a assinatura pelo adapter, grava os
  eventos normalizados e responde rápido; o processamento é assíncrono.
  """
  use Web, :controller

  require Logger

  def create(conn, %{"provider_id" => provider_id} = params) do
    with {:ok, provider} <- fetch_provider(provider_id),
         adapter = Core.Providers.adapter(provider),
         config = Core.Providers.config(provider),
         headers = Map.new(conn.req_headers),
         :ok <- adapter.verify_webhook(config, headers, conn.assigns[:raw_body] || ""),
         {:ok, events} <- adapter.parse_webhook(config, Map.delete(params, "provider_id")) do
      Enum.each(events, &Core.Webhooks.Inbound.receive(provider, &1))
      json(conn, %{received: true})
    else
      {:error, :not_found} ->
        conn |> put_status(:not_found) |> json(%{error: "not_found"})

      {:error, :invalid_signature} ->
        Logger.warning("webhook com assinatura inválida para o provedor #{provider_id}")
        conn |> put_status(:unauthorized) |> json(%{error: "invalid_signature"})

      {:error, reason} ->
        Logger.warning("webhook inválido do provedor #{provider_id}: #{inspect(reason)}")
        conn |> put_status(:bad_request) |> json(%{error: "invalid_payload"})
    end
  end

  defp fetch_provider(id) do
    with {:ok, _} <- Ecto.UUID.cast(id),
         {:ok, %{active: true} = provider} <-
           Ash.get(Core.Providers.Provider, id, authorize?: false, error?: false) do
      {:ok, provider}
    else
      _ -> {:error, :not_found}
    end
  end
end
