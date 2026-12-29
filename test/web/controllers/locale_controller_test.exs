defmodule Web.LocaleControllerTest do
  use Web.ConnCase, async: true

  test "padrão é pt-BR", %{conn: conn} do
    assert conn |> get(~p"/login") |> inertia_props() |> Map.fetch!(:locale) == "pt-BR"
  end

  test "usa o Accept-Language quando não há escolha salva", %{conn: conn} do
    conn = conn |> put_req_header("accept-language", "en-US,en;q=0.9") |> get(~p"/login")
    assert inertia_props(conn).locale == "en"
  end

  test "a escolha salva vale nas próximas páginas e traduz mensagens do backend", %{conn: conn} do
    user_fixture("platform_admin", %{email: "x@example.com"})

    conn =
      conn
      |> put_req_header("referer", "http://localhost/login")
      |> put(~p"/locale", %{"locale" => "en"})

    assert redirected_to(conn) == "/login"

    conn =
      conn
      |> recycle()
      |> post(~p"/login", %{"email" => "x@example.com", "password" => "errada-123"})

    assert %{email: "Invalid email or password"} = inertia_errors(conn)
  end

  test "idioma não suportado é recusado", %{conn: conn} do
    assert conn |> put(~p"/locale", %{"locale" => "fr"}) |> json_response(422)
  end
end
