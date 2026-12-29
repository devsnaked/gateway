defmodule Web.SessionController do
  use Web, :controller

  alias Core.Accounts

  def new(conn, _params) do
    conn
    |> assign(:page_title, gettext("Sign in"))
    |> render_inertia("Auth/Login")
  end

  def create(conn, params) do
    case Accounts.sign_in(params["email"] || "", params["password"] || "") do
      {:ok, user} ->
        return_to = get_session(conn, :return_to) || ~p"/"

        conn
        |> delete_session(:return_to)
        |> AshAuthentication.Plug.Helpers.store_in_session(user)
        |> redirect(to: return_to)

      {:error, :invalid_credentials} ->
        conn
        |> assign_errors(%{email: gettext("Invalid email or password")})
        |> redirect(to: ~p"/login")
    end
  end

  def delete(conn, _params) do
    conn
    |> AshAuthentication.Plug.Helpers.revoke_session_tokens(:gateway)
    |> configure_session(drop: true)
    |> redirect(to: ~p"/login")
  end
end
