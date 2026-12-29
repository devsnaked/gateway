defmodule Web.ApiKeyController do
  use Web, :controller

  alias Core.Merchants.ApiKey
  alias Web.Panel
  alias Web.Serializers.Integration, as: Serializer

  plug Web.Plugs.RequirePermission, "api_keys.read" when action in [:index]
  plug Web.Plugs.RequirePermission, "api_keys.manage" when action in [:create, :revoke]

  def index(conn, params) do
    actor = conn.assigns.current_user
    secret = get_session(conn, :revealed_secret)

    conn
    |> delete_session(:revealed_secret)
    |> assign_prop(:revealed_secret, secret)
    |> assign_prop(:permissions_catalog, Core.Authz.api_key_permissions())
    |> assign_prop(:filters, Map.take(params, ~w(merchant_id q)))
    |> assign_prop(:merchants, inertia_defer(fn -> merchant_options(actor) end))
    |> assign_prop(
      :api_keys,
      inertia_defer(fn ->
        ApiKey
        |> Panel.merchant_filter(params, actor)
        |> Panel.search_filter(params, [:name, :prefix, {[:merchant], :name}])
        |> Panel.page(params, actor, &Serializer.api_keys/1)
      end)
    )
    |> render_inertia("ApiKeys/Index")
  end

  def create(conn, params) do
    actor = conn.assigns.current_user

    case Core.Merchants.create_api_key(attrs(params, actor), actor: actor) do
      {:ok, key} ->
        conn
        |> put_session(:revealed_secret, key.__metadata__.secret)
        |> redirect(to: ~p"/api-keys")

      {:error, error} ->
        Panel.form_error(conn, error, ~p"/api-keys")
    end
  end

  def revoke(conn, %{"id" => id}) do
    actor = conn.assigns.current_user

    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, key} <- Ash.get(ApiKey, id, actor: actor) do
      case Core.Merchants.revoke_api_key(key, actor: actor) do
        {:ok, _key} -> redirect(conn, to: ~p"/api-keys")
        {:error, error} -> Panel.form_error(conn, error, ~p"/api-keys")
      end
    else
      _ -> Panel.not_found(conn)
    end
  end

  # Só a plataforma escolhe o cliente; para o cliente a change do domínio usa o dele.
  defp attrs(params, actor) do
    fields =
      if Core.Authz.scope(actor) == :platform,
        do: ~w(name mode permissions merchant_id),
        else: ~w(name mode permissions)

    params
    |> Map.take(fields)
    |> Map.reject(fn {_field, value} -> value == "" end)
  end

  defp merchant_options(actor) do
    if Core.Authz.scope(actor) == :platform, do: Panel.merchant_options(actor), else: []
  end
end
