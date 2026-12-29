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
        return_to = get_session(conn, :return_to) || ~p"/dashboard"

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

  # Encerra a sessão (token revogado, cookie renovado) mantendo só o idioma escolhido.
  def delete(conn, _params) do
    locale = get_session(conn, :locale)

    conn
    |> AshAuthentication.Plug.Helpers.revoke_session_tokens(:gateway)
    |> configure_session(renew: true)
    |> clear_session()
    |> then(&if(locale, do: put_session(&1, :locale, locale), else: &1))
    |> redirect(to: ~p"/login")
  end
end
