defmodule Web.HealthControllerTest do
  use Web.ConnCase, async: true

  test "GET /api/health responde ok com o banco disponível", %{conn: conn} do
    conn = get(conn, ~p"/api/health")

    assert json_response(conn, 200) == %{"status" => "ok", "database" => "ok"}
  end
end
