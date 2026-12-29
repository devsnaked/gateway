defmodule Web.Plugs.Auth do
  @moduledoc """
  Sessão do painel: carrega o usuário (com papel) a partir do token guardado
  na sessão, exige login e redireciona quem já está logado para fora do login.
  """
  use Web, :verified_routes

  import Plug.Conn
  import Phoenix.Controller, only: [redirect: 2]

  alias Core.Accounts

  @doc """
  Carrega `current_user` (ou `nil`) e define o ator do Ash. Usuário sem
  escopo válido (ex.: cliente suspenso) é tratado como deslogado.
  """
  def fetch_current_user(conn, _opts) do
    conn = AshAuthentication.Plug.Helpers.retrieve_from_session(conn, :gateway)

    with %Accounts.User{} = user <- conn.assigns[:current_user],
         user = Accounts.load_actor!(user),
         scope when not is_nil(scope) <- Core.Authz.scope(user) do
      conn
      |> assign(:current_user, user)
      |> Ash.PlugHelpers.set_actor(user)
    else
      _ -> assign(conn, :current_user, nil)
    end
  end

  @doc "Exige usuário logado; senão vai para o login guardando o destino."
  def require_authenticated(conn, _opts) do
    if conn.assigns[:current_user] do
      conn
    else
      conn
      |> maybe_store_return_to()
      |> redirect(to: ~p"/login")
      |> halt()
    end
  end

  @doc "Quem já está logado não vê a tela de login."
  def redirect_if_authenticated(conn, _opts) do
    if conn.assigns[:current_user] do
      conn |> redirect(to: ~p"/dashboard") |> halt()
    else
      conn
    end
  end

  defp maybe_store_return_to(%{method: "GET"} = conn),
    do: put_session(conn, :return_to, current_path(conn))

  defp maybe_store_return_to(conn), do: conn

  defp current_path(conn) do
    case conn.query_string do
      "" -> conn.request_path
      query -> conn.request_path <> "?" <> query
    end
  end
end
