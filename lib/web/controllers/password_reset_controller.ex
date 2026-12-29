defmodule Web.PasswordResetController do
  @moduledoc "Recuperação de senha: pedido do link por email e definição da senha nova."
  use Web, :controller

  alias Core.Accounts

  def new(conn, _params) do
    sent? = get_session(conn, :password_reset_sent) == true

    conn
    |> delete_session(:password_reset_sent)
    |> assign(:page_title, gettext("Forgot password"))
    |> assign_prop(:sent, sent?)
    |> render_inertia("Auth/ForgotPassword")
  end

  # Resposta sempre igual, exista ou não o email (sem enumeração de usuários).
  def create(conn, params) do
    :ok = Accounts.request_password_reset(params["email"] || "")

    conn
    |> put_session(:password_reset_sent, true)
    |> redirect(to: ~p"/forgot-password")
  end

  def edit(conn, %{"token" => token}) do
    conn
    |> assign(:page_title, gettext("Reset password"))
    |> assign_prop(:token, token)
    |> render_inertia("Auth/ResetPassword")
  end

  def update(conn, params) do
    token = params["token"] || ""

    case Accounts.reset_password(
           token,
           params["password"] || "",
           params["password_confirmation"] || ""
         ) do
      {:ok, _user} ->
        conn
        |> put_flash(:info, gettext("Password changed. Sign in with your new password."))
        |> redirect(to: ~p"/login")

      {:error, :invalid_token} ->
        conn
        |> assign_errors(%{
          token: gettext("This link is invalid or has expired. Request a new one.")
        })
        |> redirect(to: ~p"/reset-password/#{token}")

      {:error, error} ->
        Web.Panel.form_error(conn, error, ~p"/reset-password/#{token}")
    end
  end
end
