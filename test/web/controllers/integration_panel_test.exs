defmodule Web.IntegrationPanelTest do
  use Web.ConnCase, async: true

  alias Core.Merchants.ApiKey
  alias Core.Webhooks.{WebhookDelivery, WebhookEndpoint}

  setup do
    mine = merchant_fixture(%{name: "Loja Minha"})
    other = merchant_fixture(%{name: "Loja Outra"})

    api_key_fixture(mine, %{name: "Chave Minha"})
    api_key_fixture(other, %{name: "Chave Outra"})

    endpoint = webhook_endpoint_fixture(mine, %{url: "https://minha.example.com/hooks"})
    other_endpoint = webhook_endpoint_fixture(other, %{url: "https://outra.example.com/hooks"})

    %{
      mine: mine,
      other: other,
      endpoint: endpoint,
      other_endpoint: other_endpoint,
      delivery: delivery_fixture(endpoint),
      other_delivery: delivery_fixture(other_endpoint)
    }
  end

  # Entrega que esgotou as tentativas (gravada direto, sem chamar o endpoint).
  defp delivery_fixture(endpoint) do
    Ash.Seed.seed!(WebhookDelivery, %{
      merchant_id: endpoint.merchant_id,
      webhook_endpoint_id: endpoint.id,
      event_id: Ecto.UUID.generate(),
      event_type: "charge.paid",
      payload: %{"type" => "charge.paid", "data" => %{"id" => "c1"}},
      status: :failed,
      attempts: 7,
      last_error: "HTTP 500",
      response_status: 500
    })
  end

  defp developer(merchant), do: user_fixture("merchant_developer", %{merchant_id: merchant.id})

  # Abre a página de novo (com a sessão da resposta anterior) e lê o segredo revelado.
  defp revealed_secret(conn, path) do
    conn = get(recycle(conn), path)
    {conn, inertia_props(conn)[:revealedSecret]}
  end

  defp reload(%resource{id: id}), do: Ash.get(resource, id, authorize?: false)

  describe "chaves de API" do
    test "lista deferred: cliente vê só as próprias, sem segredo", %{conn: conn, mine: mine} do
      conn = log_in(conn, developer(mine))

      {page, props} = deferred(conn, "/api-keys", ["apiKeys", "merchants"])

      assert inertia_component(page) == "ApiKeys/Index"
      assert "apiKeys" in inertia_deferred_props(page)["default"]

      assert [%{"name" => "Chave Minha", "merchant" => %{"name" => "Loja Minha"}} = key] =
               props["apiKeys"]["data"]

      assert String.starts_with?(key["prefix"], "gw_test_")
      refute Map.has_key?(key, "secretHash")
      assert props["merchants"] == []
    end

    test "plataforma vê todas e filtra por cliente", %{conn: conn, mine: mine} do
      conn = log_in(conn, user_fixture("platform_operator"))

      {_page, props} = deferred(conn, "/api-keys", ["apiKeys", "merchants"])
      assert length(props["apiKeys"]["data"]) == 2
      assert Enum.map(props["merchants"], & &1["name"]) == ["Loja Minha", "Loja Outra"]

      {_page, props} = deferred(recycle(conn), "/api-keys?merchant_id=#{mine.id}", ["apiKeys"])
      assert [%{"name" => "Chave Minha"}] = props["apiKeys"]["data"]
    end

    test "sem api_keys.read a página é 403", %{conn: conn, mine: mine} do
      conn =
        conn
        |> log_in(user_fixture("merchant_viewer", %{merchant_id: mine.id}))
        |> get("/api-keys")

      assert conn.status == 403
      assert inertia_component(conn) == "Error"
    end

    test "criar mostra o segredo uma vez e a chave fica no cliente do usuário", %{
      conn: conn,
      mine: mine,
      other: other
    } do
      conn =
        conn
        |> log_in(developer(mine))
        |> post("/api-keys", %{
          "name" => "Loja virtual",
          "mode" => "test",
          "permissions" => ["charges.read", "charges.create"],
          "merchant_id" => other.id
        })

      assert redirected_to(conn) == "/api-keys"

      {conn, secret} = revealed_secret(conn, "/api-keys")
      assert "gw_test_" <> _ = secret

      {_conn, again} = revealed_secret(conn, "/api-keys")
      assert again == nil

      assert {:ok, key} = Core.Merchants.ApiKeys.authenticate(secret)
      assert key.name == "Loja virtual"
      assert key.merchant_id == mine.id
      assert key.permissions == ["charges.read", "charges.create"]
    end

    test "plataforma escolhe o cliente da chave", %{conn: conn, other: other} do
      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> post("/api-keys", %{
          "name" => "Da plataforma",
          "mode" => "live",
          "permissions" => ["payouts.read"],
          "merchant_id" => other.id
        })

      {_conn, secret} = revealed_secret(conn, "/api-keys")
      assert "gw_live_" <> _ = secret
      assert {:ok, %{merchant_id: merchant_id}} = Core.Merchants.ApiKeys.authenticate(secret)
      assert merchant_id == other.id
    end

    test "erros de validação voltam no formulário", %{conn: conn, mine: mine} do
      conn =
        conn
        |> log_in(developer(mine))
        |> post("/api-keys", %{"name" => "Chave", "mode" => "test", "permissions" => []})

      assert redirected_to(conn) == "/api-keys"
      assert %{"permissions" => _} = inertia_errors(conn)
    end

    test "developer revoga a própria chave; de outro cliente é 404", %{
      conn: conn,
      mine: mine,
      other: other
    } do
      conn = log_in(conn, developer(mine))
      key = api_key_fixture(mine)
      other_key = api_key_fixture(other)

      response = post(conn, "/api-keys/#{key.id}/revoke")
      assert redirected_to(response) == "/api-keys"
      assert {:ok, %ApiKey{revoked_at: %DateTime{}}} = reload(key)

      response = post(recycle(conn), "/api-keys/#{other_key.id}/revoke")
      assert response.status == 404
      assert {:ok, %ApiKey{revoked_at: nil}} = reload(other_key)
    end

    test "sem api_keys.manage não cria nem revoga", %{conn: conn, mine: mine} do
      conn = log_in(conn, user_fixture("platform_operator"))
      key = api_key_fixture(mine)

      assert post(conn, "/api-keys", %{"name" => "X"}).status == 403
      assert post(recycle(conn), "/api-keys/#{key.id}/revoke").status == 403
      assert {:ok, %ApiKey{revoked_at: nil}} = reload(key)
    end
  end

  describe "webhooks" do
    test "endpoints e entregas deferred: cliente vê só os próprios", %{
      conn: conn,
      mine: mine,
      delivery: delivery
    } do
      conn = log_in(conn, developer(mine))

      {page, props} = deferred(conn, "/webhooks", ["endpoints", "deliveries", "merchants"])

      assert inertia_component(page) == "Webhooks/Index"
      assert inertia_props(page)[:eventsCatalog] == Core.Webhooks.Events.all()

      assert [%{"url" => "https://minha.example.com/hooks", "active" => true} = endpoint] =
               props["endpoints"]

      refute Map.has_key?(endpoint, "secret")

      assert [
               %{
                 "id" => id,
                 "status" => "failed",
                 "attempts" => 7,
                 "lastError" => "HTTP 500",
                 "responseStatus" => 500,
                 "endpoint" => %{"url" => "https://minha.example.com/hooks"}
               }
             ] = props["deliveries"]["data"]

      assert id == delivery.id
    end

    test "plataforma vê todos e filtra por cliente", %{conn: conn, other: other} do
      conn = log_in(conn, user_fixture("platform_operator"))

      {_page, props} = deferred(conn, "/webhooks", ["endpoints", "deliveries", "merchants"])
      assert length(props["endpoints"]) == 2
      assert length(props["deliveries"]["data"]) == 2
      assert length(props["merchants"]) == 2

      {_page, props} =
        deferred(recycle(conn), "/webhooks?merchant_id=#{other.id}", ["endpoints", "deliveries"])

      assert [%{"url" => "https://outra.example.com/hooks"}] = props["endpoints"]
      assert [%{"merchant" => %{"name" => "Loja Outra"}}] = props["deliveries"]["data"]
    end

    test "sem webhooks.read a página é 403", %{conn: conn, mine: mine} do
      conn =
        conn
        |> log_in(user_fixture("merchant_viewer", %{merchant_id: mine.id}))
        |> get("/webhooks")

      assert conn.status == 403
    end

    test "criar endpoint revela o secret uma vez", %{conn: conn, mine: mine} do
      conn =
        conn
        |> log_in(developer(mine))
        |> post("/webhooks", %{
          "url" => "https://nova.example.com/hooks",
          "events" => ["charge.paid", "payout.failed"],
          "description" => "Loja nova",
          "active" => true
        })

      assert redirected_to(conn) == "/webhooks"

      {conn, secret} = revealed_secret(conn, "/webhooks")
      assert "whsec_" <> _ = secret
      assert {_conn, nil} = revealed_secret(conn, "/webhooks")

      endpoint =
        WebhookEndpoint
        |> Ash.read!(authorize?: false)
        |> Enum.find(&(&1.url == "https://nova.example.com/hooks"))

      assert endpoint.merchant_id == mine.id
      assert endpoint.events == ["charge.paid", "payout.failed"]
    end

    test "URL inválida devolve erro no campo url", %{conn: conn, mine: mine} do
      conn =
        conn
        |> log_in(developer(mine))
        |> post("/webhooks", %{"url" => "não é url", "events" => ["charge.paid"]})

      assert redirected_to(conn) == "/webhooks"
      assert %{"url" => _} = inertia_errors(conn)
    end

    test "editar e excluir o próprio endpoint; de outro cliente é 404", %{
      conn: conn,
      mine: mine,
      endpoint: endpoint,
      other_endpoint: other_endpoint
    } do
      conn = log_in(conn, developer(mine))

      response =
        patch(conn, "/webhooks/#{endpoint.id}", %{
          "url" => "https://minha.example.com/v2",
          "events" => ["charge.expired"],
          "active" => false
        })

      assert redirected_to(response) == "/webhooks"

      assert {:ok,
              %{url: "https://minha.example.com/v2", events: ["charge.expired"], active: false}} =
               reload(endpoint)

      assert patch(recycle(conn), "/webhooks/#{other_endpoint.id}", %{"active" => false}).status ==
               404

      assert delete(recycle(conn), "/webhooks/#{other_endpoint.id}").status == 404
      assert {:ok, _} = reload(other_endpoint)

      assert redirected_to(delete(recycle(conn), "/webhooks/#{endpoint.id}")) == "/webhooks"
      assert {:error, _} = reload(endpoint)
    end

    test "rotacionar gera um secret novo revelado", %{conn: conn, mine: mine, endpoint: endpoint} do
      conn = conn |> log_in(developer(mine)) |> post("/webhooks/#{endpoint.id}/rotate")

      assert redirected_to(conn) == "/webhooks"
      {_conn, secret} = revealed_secret(conn, "/webhooks")
      assert "whsec_" <> _ = secret
      assert secret != endpoint.__metadata__.secret
    end

    test "reenvio da própria entrega volta para pendente; de outro cliente é recusado", %{
      conn: conn,
      mine: mine,
      delivery: delivery,
      other_delivery: other_delivery
    } do
      conn = log_in(conn, developer(mine))

      response = post(conn, "/webhook-deliveries/#{other_delivery.id}/redeliver")
      assert response.status == 404
      assert {:ok, %{status: :failed}} = reload(other_delivery)

      response = post(recycle(conn), "/webhook-deliveries/#{delivery.id}/redeliver")
      assert redirected_to(response) == "/webhooks"
      assert {:ok, %{status: :pending}} = reload(delivery)
    end

    test "sem webhooks.manage não altera", %{conn: conn, delivery: delivery, endpoint: endpoint} do
      conn = log_in(conn, user_fixture("platform_operator"))

      assert post(conn, "/webhooks/#{endpoint.id}/rotate").status == 403
      assert post(recycle(conn), "/webhook-deliveries/#{delivery.id}/redeliver").status == 403
      assert {:ok, %{status: :failed}} = reload(delivery)
    end
  end
end
