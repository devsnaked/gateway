defmodule Web.PasswordResetControllerTest do
  use Web.ConnCase, async: true

  import Swoosh.TestAssertions

  @new_password "senha-nova-123"

  defp request_reset(conn, email) do
    post(conn, ~p"/forgot-password", %{"email" => email})
  end

  # Pede o reset e devolve o token do link enviado por email.
  defp reset_token(user) do
    request_reset(build_conn(), to_string(user.email))
    assert_received {:email, email}
    [_, token] = Regex.run(~r{/reset-password/([^\s"<]+)}, email.text_body)
    token
  end

  defp reset(conn, token, password \\ @new_password, confirmation \\ @new_password) do
    post(conn, ~p"/reset-password", %{
      "token" => token,
      "password" => password,
      "password_confirmation" => confirmation
    })
  end

  test "GET /forgot-password renderiza a página", %{conn: conn} do
    conn = get(conn, ~p"/forgot-password")

    assert inertia_component(conn) == "Auth/ForgotPassword"
    assert inertia_props(conn).sent == false
  end

  test "pedido para usuário ativo envia o email com link absoluto", %{conn: conn} do
    user = user_fixture("platform_operator")

    conn = request_reset(conn, to_string(user.email))
    assert redirected_to(conn) == ~p"/forgot-password"

    assert_email_sent(fn email ->
      assert email.to == [{user.name, to_string(user.email)}]
      assert email.text_body =~ Web.Endpoint.url() <> "/reset-password/"
      assert email.html_body =~ Web.Endpoint.url() <> "/reset-password/"
    end)

    page = conn |> recycle() |> get(~p"/forgot-password")
    assert inertia_props(page).sent == true
    # o estado de sucesso aparece uma vez só
    assert page |> recycle() |> get(~p"/forgot-password") |> inertia_props() |> Map.get(:sent) ==
             false
  end

  test "email desconhecido e usuário inativo não recebem nada, com a mesma resposta", %{
    conn: conn
  } do
    inactive = user_fixture("platform_operator", %{active: false})

    for email <- ["ninguem@example.com", to_string(inactive.email)] do
      conn = request_reset(conn, email)
      assert redirected_to(conn) == ~p"/forgot-password"
      assert conn |> recycle() |> get(~p"/forgot-password") |> inertia_props() |> Map.get(:sent)
    end

    assert_no_email_sent()
  end

  test "GET /reset-password/:token entrega o token à página", %{conn: conn} do
    conn = get(conn, ~p"/reset-password/abc")

    assert inertia_component(conn) == "Auth/ResetPassword"
    assert inertia_props(conn).token == "abc"
  end

  test "reset troca a senha, é de uso único e encerra as sessões antigas", %{conn: conn} do
    user = user_fixture("platform_operator")
    session = log_in(build_conn(), user)
    [cookie] = get_req_header(session, "cookie")

    token = reset_token(user)
    conn = reset(conn, token)

    assert redirected_to(conn) == ~p"/login"
    assert Phoenix.Flash.get(conn.assigns.flash, :info) =~ "Senha alterada"

    assert {:ok, _} = Core.Accounts.sign_in(to_string(user.email), @new_password)

    assert {:error, :invalid_credentials} =
             Core.Accounts.sign_in(to_string(user.email), password())

    stale = build_conn() |> put_req_header("cookie", cookie) |> get(~p"/dashboard")
    assert redirected_to(stale) == ~p"/login"

    again = reset(build_conn(), token, "outra-senha-123", "outra-senha-123")
    assert redirected_to(again) == ~p"/reset-password/#{token}"
    assert %{token: _} = inertia_errors(again)
    assert {:ok, _} = Core.Accounts.sign_in(to_string(user.email), @new_password)
  end

  test "token inválido ou expirado falha com erro na página", %{conn: conn} do
    user = user_fixture("platform_operator")

    {:ok, expired, _} =
      AshAuthentication.Jwt.token_for_user(user, %{
        "act" => "reset_password_with_token",
        "exp" => System.os_time(:second) - 60
      })

    for token <- ["nao-e-um-token", expired] do
      conn = reset(conn, token)
      assert redirected_to(conn) == ~p"/reset-password/#{token}"
      assert %{token: message} = inertia_errors(conn)
      assert message =~ "inválido"
    end

    assert {:ok, _} = Core.Accounts.sign_in(to_string(user.email), password())
  end

  test "senha curta ou sem confirmação volta com erro e não gasta o token", %{conn: conn} do
    user = user_fixture("platform_operator")
    token = reset_token(user)

    short = reset(conn, token, "curta", "curta")
    assert redirected_to(short) == ~p"/reset-password/#{token}"
    assert %{"password" => "deve ter pelo menos 8 caracteres"} = inertia_errors(short)

    mismatch = reset(build_conn(), token, @new_password, "outra-coisa-1")
    assert %{"password_confirmation" => "não confere"} = inertia_errors(mismatch)

    assert redirected_to(reset(build_conn(), token)) == ~p"/login"
  end
end
