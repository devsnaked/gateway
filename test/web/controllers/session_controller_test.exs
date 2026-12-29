defmodule Web.SessionControllerTest do
  use Web.ConnCase, async: true

  test "GET /login renderiza a página de login", %{conn: conn} do
    conn = get(conn, ~p"/login")

    assert html_response(conn, 200)
    assert inertia_component(conn) == "Auth/Login"
    assert inertia_props(conn).auth == %{user: nil, permissions: [], scope: nil}
  end

  test "páginas protegidas exigem login e voltam para o destino depois", %{conn: conn} do
    user = user_fixture("platform_operator")

    conn = get(conn, ~p"/dashboard?aba=1")
    assert redirected_to(conn) == ~p"/login"

    conn =
      conn
      |> recycle()
      |> post(~p"/login", %{"email" => to_string(user.email), "password" => password()})

    assert redirected_to(conn) == "/dashboard?aba=1"
  end

  test "login válido abre o painel com usuário e permissões compartilhados", %{conn: conn} do
    user = user_fixture("platform_operator")

    conn = conn |> log_in(user) |> get(~p"/dashboard")

    assert inertia_component(conn) == "Dashboard/Index"
    auth = inertia_props(conn).auth
    assert auth.user.id == user.id
    assert auth.scope == :platform
    assert "charges.read" in auth.permissions
    refute "charges.create" in auth.permissions
  end

  test "login inválido volta ao formulário com erro", %{conn: conn} do
    user_fixture("platform_admin", %{email: "x@example.com"})

    conn = post(conn, ~p"/login", %{"email" => "x@example.com", "password" => "errada-123"})

    assert redirected_to(conn) == ~p"/login"
    assert %{email: "Email ou senha inválidos"} = inertia_errors(conn)
  end

  test "usuário logado não vê o login", %{conn: conn} do
    conn = conn |> log_in(user_fixture()) |> get(~p"/login")
    assert redirected_to(conn) == ~p"/dashboard"
  end

  test "logout revoga o token: o cookie antigo não serve mais", %{conn: conn} do
    conn = log_in(conn, user_fixture())
    [cookie] = get_req_header(conn, "cookie")

    conn = delete(conn, ~p"/logout")
    assert redirected_to(conn) == ~p"/login"

    stale = build_conn() |> put_req_header("cookie", cookie) |> get(~p"/dashboard")
    assert redirected_to(stale) == ~p"/login"
  end

  test "logout mantém o idioma escolhido", %{conn: conn} do
    conn =
      conn
      |> log_in(user_fixture())
      |> put_req_header("referer", "http://localhost/")
      |> put(~p"/locale", %{"locale" => "en"})
      |> recycle()
      |> delete(~p"/logout")

    login = conn |> recycle() |> get(~p"/login")
    assert inertia_props(login).locale == "en"
    assert inertia_props(login).auth.user == nil
  end

  test "usuário desativado perde a sessão aberta", %{conn: conn} do
    user = user_fixture("platform_operator")
    conn = log_in(conn, user)

    Core.Accounts.update_user!(user, %{active: false}, authorize?: false)

    assert conn |> get(~p"/dashboard") |> redirected_to() == ~p"/login"
  end

  test "sem a permissão da página responde 403 com a página de erro", %{conn: conn} do
    user = user_fixture(custom_role(:platform, ~w(charges.read)))

    conn = conn |> log_in(user) |> get(~p"/dashboard")

    assert conn.status == 403
    assert inertia_component(conn) == "Error"
    assert inertia_props(conn).status == 403
  end
end
