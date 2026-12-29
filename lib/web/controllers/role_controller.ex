defmodule Web.RoleController do
  use Web, :controller

  alias Core.Accounts.Role
  alias Web.Panel
  alias Web.Serializers.Access, as: Serializer

  require Ash.Query

  plug Web.Plugs.RequirePermission, "roles.read" when action in [:index]
  plug Web.Plugs.RequirePermission, "roles.manage" when action in [:create, :update, :delete]

  def index(conn, params) do
    actor = conn.assigns.current_user

    conn
    |> assign_prop(:filters, Map.take(params, ~w(q)))
    |> assign_prop(:catalog, Core.Authz.catalog())
    |> assign_prop(
      :roles,
      inertia_defer(fn ->
        Role
        |> Panel.search_filter(params, [:name, :description])
        |> Ash.Query.sort(system?: :desc, scope: :asc, name: :asc)
        |> Ash.Query.load(:users_count)
        |> Ash.read!(actor: actor)
        |> Serializer.roles()
      end)
    )
    |> render_inertia("Roles/Index")
  end

  def create(conn, params) do
    attrs = Map.take(params, ~w(name description scope permissions))

    case Core.Accounts.create_role(attrs, actor: conn.assigns.current_user) do
      {:ok, _role} -> redirect(conn, to: ~p"/roles")
      {:error, error} -> Panel.form_error(conn, error, ~p"/roles")
    end
  end

  def update(conn, %{"id" => id} = params) do
    with_role(conn, id, fn role, actor ->
      Core.Accounts.update_role(role, Map.take(params, ~w(name description permissions)),
        actor: actor
      )
    end)
  end

  def delete(conn, %{"id" => id}) do
    with_role(conn, id, &Core.Accounts.destroy_role(&1, actor: &2))
  end

  # Busca o papel visível ao ator e aplica a ação; erros voltam à página.
  defp with_role(conn, id, fun) do
    actor = conn.assigns.current_user

    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, role} <- Core.Accounts.get_role(id, actor: actor) do
      case fun.(role, actor) do
        {:error, error} -> Panel.form_error(conn, error, ~p"/roles")
        _ok -> redirect(conn, to: ~p"/roles")
      end
    else
      _ -> Panel.not_found(conn)
    end
  end
end
