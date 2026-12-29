defmodule Core.Webhooks.DeliveryTest do
  use Core.DataCase, async: true

  alias Core.Webhooks
  alias Core.Webhooks.{Delivery, WebhookDelivery}

  setup do
    developer = user_fixture("merchant_developer")
    merchant = developer.merchant
    endpoint = webhook_endpoint_fixture(merchant, %{events: ["charge.paid", "payout.completed"]})
    %{developer: developer, merchant: merchant, endpoint: endpoint}
  end

  defp stub_endpoint(status) do
    test = self()

    Req.Test.stub(Delivery, fn conn ->
      {:ok, body, conn} = Plug.Conn.read_body(conn)
      send(test, {:webhook, conn.request_path, Map.new(conn.req_headers), body})
      conn |> Plug.Conn.put_status(status) |> Req.Test.json(%{})
    end)
  end

  defp run, do: AshOban.Test.schedule_and_run_triggers({WebhookDelivery, :deliver})
  defp reload(delivery), do: Ash.get!(WebhookDelivery, delivery.id, authorize?: false)

  describe "publicação" do
    test "cria entrega só para endpoints ativos do cliente inscritos no evento", %{
      merchant: merchant,
      endpoint: endpoint
    } do
      webhook_endpoint_fixture(merchant, %{events: ["charge.expired"]})
      webhook_endpoint_fixture(merchant, %{events: ["charge.paid"], active: false})
      webhook_endpoint_fixture(merchant_fixture(), %{events: ["charge.paid"]})

      assert [delivery] = Webhooks.publish(merchant.id, "charge.paid", %{id: "c1"})
      assert delivery.webhook_endpoint_id == endpoint.id
      assert delivery.payload["type"] == "charge.paid"
      assert delivery.payload["data"] == %{"id" => "c1"}
    end
  end

  describe "entrega" do
    test "envia o corpo assinado com HMAC-SHA256 e marca entregue", %{
      merchant: merchant,
      endpoint: endpoint
    } do
      stub_endpoint(200)
      [delivery] = Webhooks.publish(merchant.id, "charge.paid", %{id: "c1"})

      run()

      assert_received {:webhook, "/hooks", headers, body}
      assert headers["x-gateway-event"] == "charge.paid"
      assert headers["x-gateway-event-id"] == delivery.event_id

      ["t=" <> t, "v1=" <> v1] = String.split(headers["x-gateway-signature"], ",")
      secret = endpoint.__metadata__.secret
      assert v1 == Delivery.signature(secret, String.to_integer(t), body)
      assert %{"type" => "charge.paid", "data" => %{"id" => "c1"}} = Jason.decode!(body)

      delivered = reload(delivery)
      assert delivered.status == :delivered
      assert delivered.attempts == 1
      assert delivered.response_status == 200
    end

    test "falha reagenda com backoff e desiste no limite de tentativas", %{merchant: merchant} do
      stub_endpoint(500)
      [delivery] = Webhooks.publish(merchant.id, "charge.paid", %{id: "c1"})

      run()

      retry = reload(delivery)
      assert retry.status == :pending
      assert retry.attempts == 1
      assert retry.response_status == 500
      assert_in_delta DateTime.diff(retry.next_attempt_at, DateTime.utc_now()), 30, 3

      # horário da aplicação (o relógio do Postgres no Docker pode divergir)
      Repo.query!(
        "update webhook_deliveries set attempts = $1, next_attempt_at = $2 where id = $3",
        [
          Delivery.max_attempts() - 1,
          DateTime.add(DateTime.utc_now(), -60),
          Ecto.UUID.dump!(delivery.id)
        ]
      )

      run()
      assert %{status: :failed, attempts: attempts} = reload(delivery)
      assert attempts == Delivery.max_attempts()
    end

    test "endpoint desativado encerra a entrega", %{merchant: merchant, endpoint: endpoint} do
      [delivery] = Webhooks.publish(merchant.id, "charge.paid", %{id: "c1"})
      Webhooks.update_webhook_endpoint!(endpoint, %{active: false}, authorize?: false)

      run()
      assert %{status: :failed, last_error: "endpoint disabled or removed"} = reload(delivery)
    end

    test "cliente reenvia uma entrega; outro cliente não", %{
      merchant: merchant,
      developer: developer
    } do
      stub_endpoint(500)
      [delivery] = Webhooks.publish(merchant.id, "charge.paid", %{id: "c1"})
      run()

      stub_endpoint(200)
      assert {:ok, _} = Webhooks.redeliver_webhook(reload(delivery), actor: developer)
      run()
      assert reload(delivery).status == :delivered

      stranger = user_fixture("merchant_developer")

      assert {:error, %Ash.Error.Forbidden{}} =
               Webhooks.redeliver_webhook(reload(delivery), actor: stranger)

      assert Webhooks.list_webhook_deliveries!(actor: stranger) == []
    end

    test "o secret do endpoint não é decifrável por usuário", %{
      endpoint: endpoint,
      developer: developer
    } do
      assert {:error, _} = Ash.load(endpoint, :secret, actor: developer)
    end
  end

  describe "ponta a ponta" do
    test "cobrança paga gera a entrega charge.paid ao cliente", %{merchant: merchant} do
      Core.ProviderStub.stub(fn "POST", "/v3/cashin/" <> rest, _ ->
        Core.ProviderStub.qrcode(String.replace(rest, "qrcode/dynamic/cob/", ""))
      end)

      route_fixture(merchant, provider_fixture(), :pix_in)

      {:ok, key} =
        Core.Merchants.ApiKeys.authenticate(api_key_fixture(merchant).__metadata__.secret)

      {:ok, charge} = Core.Payments.create_charge(%{amount_cents: 300}, actor: key)

      charge
      |> Ash.Changeset.for_update(:mark_paid, %{paid_amount_cents: 300}, authorize?: false)
      |> Ash.update!()

      assert [%{event_type: "charge.paid", payload: payload}] =
               Webhooks.list_webhook_deliveries!(authorize?: false)

      assert payload["data"]["id"] == charge.id
      assert payload["data"]["status"] == "paid"
      refute Map.has_key?(payload["data"], "provider_id")
    end
  end
end
