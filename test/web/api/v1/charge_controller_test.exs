defmodule Web.Api.V1.ChargeControllerTest do
  use Web.ConnCase, async: true

  import OpenApiSpex.TestAssertions

  alias Core.ProviderStub

  setup do
    merchant = merchant_fixture()
    route_fixture(merchant, provider_fixture(), :pix_in)
    key = api_key_fixture(merchant)

    ProviderStub.stub(fn "POST", "/v3/cashin/qrcode/dynamic/cob/" <> txid, _ ->
      ProviderStub.qrcode(txid)
    end)

    %{merchant: merchant, secret: key.__metadata__.secret, key: key, spec: Web.ApiSpec.spec()}
  end

  defp authed(conn, secret) do
    conn
    |> put_req_header("authorization", "Bearer " <> secret)
    |> put_req_header("content-type", "application/json")
  end

  defp create(conn, secret, body),
    do: conn |> authed(secret) |> post(~p"/api/v1/charges", Jason.encode!(body))

  describe "autenticação" do
    test "sem chave, chave inválida ou revogada recebe 401", %{
      conn: conn,
      secret: secret,
      key: key
    } do
      assert %{"error" => %{"code" => "unauthorized"}} =
               conn |> get(~p"/api/v1/charges") |> json_response(401)

      assert build_conn()
             |> authed("gw_test_invalida")
             |> get(~p"/api/v1/charges")
             |> json_response(401)

      Core.Merchants.revoke_api_key!(key, authorize?: false)
      assert build_conn() |> authed(secret) |> get(~p"/api/v1/charges") |> json_response(401)
    end

    test "chave sem permissão de criar recebe 403", %{conn: conn, merchant: merchant} do
      read_only = api_key_fixture(merchant, %{permissions: ["charges.read"]}).__metadata__.secret

      assert %{"error" => %{"code" => "forbidden"}} =
               conn |> create(read_only, %{amount_cents: 100}) |> json_response(403)
    end
  end

  describe "criação" do
    test "cria e responde no schema Charge", %{conn: conn, secret: secret, spec: spec} do
      body =
        conn
        |> create(secret, %{
          amount_cents: 2590,
          description: "Pedido 42",
          payer: %{name: "Ana", document: "12345678909"}
        })
        |> json_response(201)

      assert_schema(body, "Charge", spec)
      assert body["status"] == "pending"
      assert body["mode"] == "test"
      assert body["pix_copy_paste"] =~ body["txid"]
      refute Map.has_key?(body, "provider_id")
    end

    test "external_id repetido devolve a mesma cobrança; com outro valor é 409", %{
      conn: conn,
      secret: secret
    } do
      first =
        conn |> create(secret, %{amount_cents: 500, external_id: "p-1"}) |> json_response(201)

      again =
        build_conn()
        |> create(secret, %{amount_cents: 500, external_id: "p-1"})
        |> json_response(201)

      assert again["id"] == first["id"]

      assert %{"error" => %{"code" => "conflict", "fields" => %{"external_id" => _}}} =
               build_conn()
               |> create(secret, %{amount_cents: 501, external_id: "p-1"})
               |> json_response(409)
    end

    test "dados inválidos: 422 com campos, no idioma pedido", %{
      conn: conn,
      secret: secret,
      spec: spec
    } do
      body = conn |> create(secret, %{amount_cents: 0}) |> json_response(422)
      assert_schema(body, "Error", spec)

      assert %{"error" => %{"code" => "validation_error", "fields" => %{"amount_cents" => pt}}} =
               body

      assert pt =~ "maior ou igual"

      en =
        build_conn()
        |> put_req_header("accept-language", "en-US")
        |> create(secret, %{amount_cents: 0})
        |> json_response(422)

      assert en["error"]["message"] == "Invalid request"
      assert en["error"]["fields"]["amount_cents"] =~ "greater than or equal"
    end

    test "campos desconhecidos são ignorados", %{conn: conn, secret: secret} do
      body =
        conn
        |> create(secret, %{amount_cents: 100, merchant_id: Ecto.UUID.generate(), status: "paid"})
        |> json_response(201)

      assert body["status"] == "pending"
    end

    test "cliente sem rota de provedor recebe 422 explicando", %{conn: conn} do
      secret = api_key_fixture(merchant_fixture()).__metadata__.secret

      assert %{
               "error" => %{
                 "code" => "validation_error",
                 "message" => "nenhum provedor disponível para esta operação"
               }
             } =
               conn |> create(secret, %{amount_cents: 100}) |> json_response(422)
    end
  end

  describe "consulta e listagem" do
    test "consulta a própria cobrança; de outro cliente ou id inválido é 404", %{
      conn: conn,
      secret: secret
    } do
      %{"id" => id} = conn |> create(secret, %{amount_cents: 100}) |> json_response(201)

      assert %{"id" => ^id} =
               build_conn()
               |> authed(secret)
               |> get(~p"/api/v1/charges/#{id}")
               |> json_response(200)

      other_merchant = merchant_fixture()
      other = api_key_fixture(other_merchant).__metadata__.secret

      assert %{"error" => %{"code" => "not_found"}} =
               build_conn()
               |> authed(other)
               |> get(~p"/api/v1/charges/#{id}")
               |> json_response(404)

      assert build_conn()
             |> authed(secret)
             |> get(~p"/api/v1/charges/nao-existe")
             |> json_response(404)
    end

    test "lista paginada por cursor, mais recentes primeiro, com filtro", %{
      conn: conn,
      secret: secret,
      spec: spec
    } do
      ids =
        for n <- 1..3,
            do: (conn |> create(secret, %{amount_cents: n * 100}) |> json_response(201))["id"]

      page1 =
        build_conn() |> authed(secret) |> get(~p"/api/v1/charges?limit=2") |> json_response(200)

      assert_schema(page1, "ChargeList", spec)
      assert page1["has_more"]
      assert length(page1["data"]) == 2

      page2 =
        build_conn()
        |> authed(secret)
        |> get(~p"/api/v1/charges?limit=2&cursor=#{page1["next_cursor"]}")
        |> json_response(200)

      refute page2["has_more"]
      assert Enum.map(page1["data"] ++ page2["data"], & &1["id"]) |> Enum.sort() == Enum.sort(ids)

      assert %{"data" => []} =
               build_conn()
               |> authed(secret)
               |> get(~p"/api/v1/charges?status=paid")
               |> json_response(200)

      assert build_conn()
             |> authed(secret)
             |> get(~p"/api/v1/charges?status=xyz")
             |> json_response(422)
    end

    test "listagem não mostra cobranças de outro cliente", %{conn: conn, secret: secret} do
      conn |> create(secret, %{amount_cents: 100}) |> json_response(201)
      other = api_key_fixture(merchant_fixture()).__metadata__.secret

      assert %{"data" => [], "has_more" => false} =
               build_conn() |> authed(other) |> get(~p"/api/v1/charges") |> json_response(200)
    end
  end
end
