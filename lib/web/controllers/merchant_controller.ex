defmodule Web.MerchantController do
  use Web, :controller

  require Ash.Query

  alias Core.Merchants.Merchant
  alias Core.Providers.{MerchantProvider, Provider}
  alias Web.Panel
  alias Web.Serializers.Merchants, as: Serializer

  plug Web.Plugs.RequirePermission, "merchants.read" when action in [:index, :show]

  plug Web.Plugs.RequirePermission,
       "merchants.manage" when action in [:create, :update, :suspend, :activate]

  def index(conn, params) do
    actor = conn.assigns.current_user

    case Core.Authz.scope(actor) do
      # Usuário de cliente só enxerga o próprio cliente: vai direto ao detalhe.
      :merchant ->
        redirect(conn, to: ~p"/merchants/#{Core.Authz.merchant_id(actor)}")

      _ ->
        conn
        |> assign_prop(:filters, Map.take(params, ~w(q)))
        |> assign_prop(
          :merchants,
          inertia_defer(fn ->
            Merchant
            |> Panel.search_filter(params, [:name, :document, :email])
            |> Panel.page(params, actor, &Serializer.merchants/1)
          end)
        )
        |> render_inertia("Merchants/Index")
    end
  end

  def show(conn, %{"id" => id}) do
    actor = conn.assigns.current_user

    case fetch(id, actor) do
      {:ok, merchant} ->
        conn
        |> assign_prop(:id, merchant.id)
        |> assign_prop(:merchant, inertia_defer(fn -> Serializer.merchant(merchant) end))
        |> assign_routing(merchant, actor)
        |> render_inertia("Merchants/Show")

      :error ->
        Panel.not_found(conn)
    end
  end

  def create(conn, params) do
    case Core.Merchants.create_merchant(Map.take(params, ~w(name document email)),
           actor: conn.assigns.current_user
         ) do
      {:ok, _merchant} -> redirect(conn, to: ~p"/merchants")
      {:error, error} -> Panel.form_error(conn, error, ~p"/merchants")
    end
  end

  def update(conn, %{"id" => id} = params) do
    actor = conn.assigns.current_user

    with {:ok, merchant} <- fetch(id, actor) do
      merchant
      |> Core.Merchants.update_merchant(Map.take(params, ~w(name email)), actor: actor)
      |> back(conn, merchant)
    else
      :error -> Panel.not_found(conn)
    end
  end

  def suspend(conn, %{"id" => id}) do
    actor = conn.assigns.current_user

    with {:ok, merchant} <- fetch(id, actor) do
      merchant |> Core.Merchants.suspend_merchant(actor: actor) |> back(conn, merchant)
    else
      :error -> Panel.not_found(conn)
    end
  end

  def activate(conn, %{"id" => id}) do
    actor = conn.assigns.current_user

    with {:ok, merchant} <- fetch(id, actor) do
      merchant |> Core.Merchants.activate_merchant(actor: actor) |> back(conn, merchant)
    else
      :error -> Panel.not_found(conn)
    end
  end

  defp fetch(id, actor) do
    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, merchant} <- Core.Merchants.get_merchant(id, actor: actor) do
      {:ok, merchant}
    else
      _ -> :error
    end
  end

  defp back({:ok, _}, conn, merchant), do: redirect(conn, to: ~p"/merchants/#{merchant.id}")

  defp back({:error, error}, conn, merchant),
    do: Panel.form_error(conn, error, ~p"/merchants/#{merchant.id}")

  # Rotas e provedores só para a plataforma com acesso a provedores/roteamento.
  defp assign_routing(conn, merchant, actor) do
    if Core.Authz.can?(actor, "providers.read") or Core.Authz.can?(actor, "routing.manage") do
      conn
      |> assign_prop(:routes, inertia_defer(fn -> routes(merchant, actor) end))
      |> assign_prop(:providers, inertia_defer(fn -> providers(actor) end))
    else
      conn
    end
  end

  defp routes(merchant, actor) do
    MerchantProvider
    |> Ash.Query.filter(merchant_id == ^merchant.id)
    |> Ash.Query.sort(method: :asc, priority: :asc, inserted_at: :asc)
    |> Ash.Query.load(:provider)
    |> Ash.read!(actor: actor)
    |> Serializer.routes()
  end

  defp providers(actor) do
    Provider
    |> Ash.Query.filter(active == true)
    |> Ash.Query.sort(name: :asc)
    |> Ash.read!(actor: actor)
    |> Serializer.provider_options()
  end
end
