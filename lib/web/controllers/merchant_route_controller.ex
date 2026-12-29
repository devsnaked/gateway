defmodule Web.MerchantRouteController do
  use Web, :controller

  alias Core.Providers.MerchantProvider
  alias Web.Panel

  plug Web.Plugs.RequirePermission, "routing.manage"

  def create(conn, %{"merchant_id" => merchant_id} = params) do
    case Ecto.UUID.cast(merchant_id) do
      {:ok, merchant_id} ->
        params
        |> Map.take(~w(provider_id method priority active))
        |> Map.put("merchant_id", merchant_id)
        |> Core.Providers.create_merchant_provider(actor: conn.assigns.current_user)
        |> back(conn, merchant_id)

      :error ->
        Panel.not_found(conn)
    end
  end

  def update(conn, %{"id" => id} = params) do
    actor = conn.assigns.current_user

    with {:ok, route} <- fetch(id, actor) do
      route
      |> Core.Providers.update_merchant_provider(Map.take(params, ~w(priority active)),
        actor: actor
      )
      |> back(conn, route.merchant_id)
    else
      :error -> Panel.not_found(conn)
    end
  end

  def delete(conn, %{"id" => id}) do
    actor = conn.assigns.current_user

    with {:ok, route} <- fetch(id, actor) do
      route
      |> Core.Providers.destroy_merchant_provider(actor: actor)
      |> back(conn, route.merchant_id)
    else
      :error -> Panel.not_found(conn)
    end
  end

  defp fetch(id, actor) do
    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, route} <- Ash.get(MerchantProvider, id, actor: actor) do
      {:ok, route}
    else
      _ -> :error
    end
  end

  defp back(:ok, conn, merchant_id), do: redirect(conn, to: ~p"/merchants/#{merchant_id}")
  defp back({:ok, _}, conn, merchant_id), do: redirect(conn, to: ~p"/merchants/#{merchant_id}")

  defp back({:error, error}, conn, merchant_id),
    do: Panel.form_error(conn, error, ~p"/merchants/#{merchant_id}")
end
