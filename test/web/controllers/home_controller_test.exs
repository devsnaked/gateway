defmodule Web.HomeControllerTest do
  use Web.ConnCase, async: true

  test "a home é pública", %{conn: conn} do
    conn = get(conn, ~p"/")

    assert html_response(conn, 200)
    assert inertia_component(conn) == "Home"
    assert inertia_props(conn).auth.user == nil
  end

  test "logado, a home continua acessível e sabe quem é o usuário", %{conn: conn} do
    user = user_fixture("merchant_viewer")
    conn = conn |> log_in(user) |> get(~p"/")

    assert inertia_component(conn) == "Home"
    assert inertia_props(conn).auth.user.id == user.id
  end

  test "login leva ao painel em /dashboard", %{conn: conn} do
    user = user_fixture("platform_operator")

    conn = post(conn, ~p"/login", %{"email" => to_string(user.email), "password" => password()})
    assert redirected_to(conn) == ~p"/dashboard"
  end
end
