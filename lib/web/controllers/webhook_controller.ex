defmodule Web.WebhookController do
  use Web, :controller

  require Ash.Query

  alias Core.Webhooks.{WebhookDelivery, WebhookEndpoint}
  alias Web.Panel
  alias Web.Serializers.Integration, as: Serializer

  plug Web.Plugs.RequirePermission, "webhooks.read" when action in [:index]

  plug Web.Plugs.RequirePermission,
       "webhooks.manage" when action in [:create, :update, :delete, :rotate, :redeliver]

  def index(conn, params) do
    actor = conn.assigns.current_user
    secret = get_session(conn, :revealed_secret)

    conn
    |> delete_session(:revealed_secret)
    |> assign_prop(:revealed_secret, secret)
    |> assign_prop(:events_catalog, Core.Webhooks.Events.all())
    |> assign_prop(:filters, Map.take(params, ~w(merchant_id q)))
    |> assign_prop(:merchants, inertia_defer(fn -> merchant_options(actor) end))
    |> assign_prop(
      :endpoints,
      inertia_defer(fn ->
        WebhookEndpoint
        |> Panel.merchant_filter(params, actor)
        |> Panel.search_filter(params, [:url, :description, {[:merchant], :name}])
        |> Ash.Query.sort(inserted_at: :desc, id: :desc)
        |> Ash.read!(actor: actor)
        |> Serializer.endpoints()
      end)
    )
    |> assign_prop(
      :deliveries,
      inertia_defer(fn ->
        WebhookDelivery
        |> Panel.merchant_filter(params, actor)
        |> Panel.search_filter(params, [
          :event_type,
          :last_error,
          {[:webhook_endpoint], :url}
        ])
        |> Panel.page(params, actor, &Serializer.deliveries/1)
      end)
    )
    |> render_inertia("Webhooks/Index")
  end

  def create(conn, params) do
    actor = conn.assigns.current_user
    fields = if Core.Authz.scope(actor) == :platform, do: ["merchant_id"], else: []

    case Core.Webhooks.create_webhook_endpoint(attrs(params, fields), actor: actor) do
      {:ok, endpoint} -> reveal(conn, endpoint.__metadata__.secret)
      {:error, error} -> Panel.form_error(conn, error, ~p"/webhooks")
    end
  end

  def update(conn, %{"id" => id} = params) do
    actor = conn.assigns.current_user

    with_endpoint(conn, id, fn endpoint ->
      case Core.Webhooks.update_webhook_endpoint(endpoint, attrs(params, []), actor: actor) do
        {:ok, _endpoint} -> redirect(conn, to: ~p"/webhooks")
        {:error, error} -> Panel.form_error(conn, error, ~p"/webhooks")
      end
    end)
  end

  def delete(conn, %{"id" => id}) do
    actor = conn.assigns.current_user

    with_endpoint(conn, id, fn endpoint ->
      case Core.Webhooks.destroy_webhook_endpoint(endpoint, actor: actor) do
        :ok -> redirect(conn, to: ~p"/webhooks")
        {:error, error} -> Panel.form_error(conn, error, ~p"/webhooks")
      end
    end)
  end

  def rotate(conn, %{"id" => id}) do
    actor = conn.assigns.current_user

    with_endpoint(conn, id, fn endpoint ->
      case Core.Webhooks.rotate_webhook_secret(endpoint, actor: actor) do
        {:ok, endpoint} -> reveal(conn, endpoint.__metadata__.secret)
        {:error, error} -> Panel.form_error(conn, error, ~p"/webhooks")
      end
    end)
  end

  def redeliver(conn, %{"id" => id}) do
    actor = conn.assigns.current_user

    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, delivery} <- Ash.get(WebhookDelivery, id, actor: actor) do
      case Core.Webhooks.redeliver_webhook(delivery, actor: actor) do
        {:ok, _delivery} -> redirect(conn, to: ~p"/webhooks")
        {:error, error} -> Panel.form_error(conn, error, ~p"/webhooks")
      end
    else
      _ -> Panel.not_found(conn)
    end
  end

  # Endpoint visível ao usuário (de outro cliente ou inexistente → 404).
  defp with_endpoint(conn, id, fun) do
    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, endpoint} <-
           Core.Webhooks.get_webhook_endpoint(id, actor: conn.assigns.current_user) do
      fun.(endpoint)
    else
      _ -> Panel.not_found(conn)
    end
  end

  # O secret só aparece na próxima página (uma vez); ver `index/2`.
  defp reveal(conn, secret) do
    conn
    |> put_session(:revealed_secret, secret)
    |> redirect(to: ~p"/webhooks")
  end

  # O secret nunca vem do formulário; o cliente do registro só a plataforma escolhe.
  defp attrs(params, extra) do
    params
    |> Map.take(~w(url events description active) ++ extra)
    |> Map.reject(fn {field, value} -> field == "merchant_id" and value == "" end)
  end

  defp merchant_options(actor) do
    if Core.Authz.scope(actor) == :platform, do: Panel.merchant_options(actor), else: []
  end
end
