defmodule Web.DocsControllerTest do
  use Web.ConnCase, async: true

  test "sem login vai para o login e volta para a documentação", %{conn: conn} do
    conn = get(conn, ~p"/docs")
    assert redirected_to(conn) == ~p"/login"

    user = user_fixture("merchant_viewer")

    conn =
      conn
      |> recycle()
      |> post(~p"/login", %{"email" => to_string(user.email), "password" => password()})

    assert redirected_to(conn) == ~p"/docs"
  end

  test "qualquer usuário logado abre, mesmo sem permissões de painel", %{conn: conn} do
    role = custom_role(:merchant, ~w(charges.read))

    conn =
      conn |> log_in(user_fixture(role, %{merchant_id: merchant_fixture().id})) |> get(~p"/docs")

    assert inertia_component(conn) == "Docs/Index"
    assert inertia_props(conn).baseUrl == Web.Endpoint.url() <> "/api/v1"
  end
end
