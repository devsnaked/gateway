defmodule Web.Api.V1.PayoutControllerTest do
  use Web.ConnCase, async: true

  import OpenApiSpex.TestAssertions

  alias Core.ProviderStub

  setup do
    merchant = merchant_fixture()
    route_fixture(merchant, provider_fixture(), :pix_out)

    ProviderStub.stub(fn
      "POST", "/v3/payment-intent/pix/key", _ ->
        ProviderStub.intent("PENDING", %{"id" => "intent-1"})

      "PUT", _, _ ->
        ProviderStub.intent("processing", %{"id" => "intent-1"})
    end)

    %{
      secret: api_key_fixture(merchant).__metadata__.secret,
      merchant: merchant,
      spec: Web.ApiSpec.spec()
    }
  end

  defp authed(conn, secret) do
    conn
    |> put_req_header("authorization", "Bearer " <> secret)
    |> put_req_header("content-type", "application/json")
  end

  @body %{amount_cents: 10_000, key_type: "cpf", key: "123.456.789-09", external_id: "saque-7"}

  test "cria pagamento autorizado e responde no schema Payout", %{
    conn: conn,
    secret: secret,
    spec: spec
  } do
    body =
      conn
      |> authed(secret)
      |> post(~p"/api/v1/payouts", Jason.encode!(@body))
      |> json_response(201)

    assert_schema(body, "Payout", spec)
    assert body["status"] == "authorized"
    assert body["key"] == "12345678909"
    assert body["fee_cents"] == 50
  end

  test "tipo de chave desconhecido e chave inválida são 422", %{conn: conn, secret: secret} do
    assert %{"error" => %{"fields" => %{"key_type" => _}}} =
             conn
             |> authed(secret)
             |> post(~p"/api/v1/payouts", Jason.encode!(%{@body | key_type: "banana"}))
             |> json_response(422)

    assert %{"error" => %{"fields" => %{"key" => _}}} =
             build_conn()
             |> authed(secret)
             |> post(~p"/api/v1/payouts", Jason.encode!(%{@body | key: "111"}))
             |> json_response(422)
  end

  test "consulta, listagem e isolamento", %{conn: conn, secret: secret, spec: spec} do
    %{"id" => id} =
      conn
      |> authed(secret)
      |> post(~p"/api/v1/payouts", Jason.encode!(@body))
      |> json_response(201)

    assert %{"id" => ^id} =
             build_conn()
             |> authed(secret)
             |> get(~p"/api/v1/payouts/#{id}")
             |> json_response(200)

    list =
      build_conn()
      |> authed(secret)
      |> get(~p"/api/v1/payouts?external_id=saque-7")
      |> json_response(200)

    assert_schema(list, "PayoutList", spec)
    assert [%{"id" => ^id}] = list["data"]

    other = api_key_fixture(merchant_fixture()).__metadata__.secret
    assert build_conn() |> authed(other) |> get(~p"/api/v1/payouts/#{id}") |> json_response(404)
  end

  test "chave só de cobrança não cria pagamento", %{conn: conn, merchant: merchant} do
    charges_only =
      api_key_fixture(merchant, %{permissions: ["charges.create", "charges.read"]}).__metadata__.secret

    assert conn
           |> authed(charges_only)
           |> post(~p"/api/v1/payouts", Jason.encode!(@body))
           |> json_response(403)
  end
end
