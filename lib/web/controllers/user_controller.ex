defmodule Web.UserController do
  use Web, :controller

  alias Core.Accounts.User
  alias Web.Panel
  alias Web.Serializers.Access, as: Serializer

  plug Web.Plugs.RequirePermission, "users.read" when action in [:index]
  plug Web.Plugs.RequirePermission, "users.manage" when action in [:create, :update, :password]

  def index(conn, params) do
    actor = conn.assigns.current_user

    conn
    |> assign_prop(:filters, Map.take(params, ~w(merchant_id q)))
    |> assign_prop(
      :users,
      inertia_defer(fn ->
        User
        |> Panel.merchant_filter(params, actor)
        |> Panel.search_filter(params, [:name, :email])
        |> Panel.page(params, actor, &Serializer.users/1)
      end)
    )
    |> assign_prop(:roles, inertia_defer(fn -> assignable_roles(actor) end))
    |> assign_prop(:merchants, inertia_defer(fn -> merchant_options(actor) end))
    |> render_inertia("Users/Index")
  end

  def create(conn, params) do
    attrs =
      params
      |> Map.take(~w(name email password role_id active merchant_id))
      |> Map.reject(fn {_key, value} -> value == "" end)

    case Core.Accounts.create_user(attrs, actor: conn.assigns.current_user) do
      {:ok, _user} -> redirect(conn, to: ~p"/users")
      {:error, error} -> Panel.form_error(conn, error, ~p"/users")
    end
  end

  def update(conn, %{"id" => id} = params) do
    with_user(conn, id, fn user, actor ->
      Core.Accounts.update_user(user, Map.take(params, ~w(name email role_id active)),
        actor: actor
      )
    end)
  end

  def password(conn, %{"id" => id} = params) do
    with_user(conn, id, fn user, actor ->
      Core.Accounts.set_user_password(user, params["password"] || "", actor: actor)
    end)
  end

  # Busca o usuário visível ao ator e aplica a ação; erros voltam ao formulário.
  defp with_user(conn, id, fun) do
    actor = conn.assigns.current_user

    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, user} <- Core.Accounts.get_user(id, actor: actor) do
      case fun.(user, actor) do
        {:ok, _user} -> redirect(conn, to: ~p"/users")
        {:error, error} -> Panel.form_error(conn, error, ~p"/users")
      end
    else
      _ -> Panel.not_found(conn)
    end
  end

  # Papéis que o ator pode atribuir: os que ele enxerga e cujas permissões ele
  # tem todas (o domínio valida de novo ao gravar).
  defp assignable_roles(actor) do
    if Core.Authz.can?(actor, "users.manage") do
      permissions = Core.Authz.permissions(actor)

      [actor: actor]
      |> Core.Accounts.list_roles!()
      |> Enum.filter(&(&1.permissions -- permissions == []))
      |> Enum.sort_by(& &1.name)
      |> Enum.map(&Serializer.role_ref/1)
    else
      []
    end
  end

  defp merchant_options(actor) do
    if Core.Authz.scope(actor) == :platform, do: Panel.merchant_options(actor), else: []
  end
end
