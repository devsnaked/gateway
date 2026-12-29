defmodule Web.Plugs.RequirePermission do
  @moduledoc """
  Barra a página quando o usuário não tem a permissão (403 com a página de
  erro). É só a porta da tela: os dados continuam protegidos pelas policies.

      plug Web.Plugs.RequirePermission, "providers.read"
      plug Web.Plugs.RequirePermission, "providers.manage" when action in [:create]
  """
  import Plug.Conn

  def init(permission) when is_binary(permission), do: permission

  def call(conn, permission) do
    if Core.Authz.can?(conn.assigns[:current_user], permission) do
      conn
    else
      conn
      |> put_status(:forbidden)
      |> Inertia.Controller.render_inertia("Error", %{status: 403})
      |> halt()
    end
  end
end
