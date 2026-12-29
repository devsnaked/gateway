defmodule Web.ApiSpecTest do
  use Web.ConnCase, async: true

  test "openapi.json descreve só as rotas v1 com autenticação Bearer", %{conn: conn} do
    spec = conn |> get("/api/v1/openapi.json") |> json_response(200)

    assert Map.keys(spec["paths"]) |> Enum.sort() ==
             [
               "/api/v1/charges",
               "/api/v1/charges/{id}",
               "/api/v1/payouts",
               "/api/v1/payouts/{id}"
             ]

    assert spec["components"]["securitySchemes"]["api_key"]["scheme"] == "bearer"
    assert Map.has_key?(spec["paths"]["/api/v1/charges"], "post")
  end

  test "Swagger UI abre", %{conn: conn} do
    assert conn |> get("/api/v1/docs") |> html_response(200) =~ "swagger"
  end
end
