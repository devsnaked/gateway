defmodule Core.Payments.PayoutTest do
  use Core.DataCase, async: true

  alias Core.Payments
  alias Core.Payments.Payout
  alias Core.ProviderStub

  setup do
    merchant = merchant_fixture()
    provider = provider_fixture()
    route_fixture(merchant, provider, :pix_out)

    {:ok, key} =
      Core.Merchants.ApiKeys.authenticate(api_key_fixture(merchant).__metadata__.secret)

    %{merchant: merchant, provider: provider, key: key}
  end

  @params %{amount_cents: 1000, key_type: :cpf, key: "123.456.789-09", description: "Saque"}

  defp stub_flow(confirm_response) do
    ProviderStub.stub(fn
      "POST", "/v3/payment-intent/pix/key", _ ->
        ProviderStub.intent("PENDING", %{"id" => "intent-1"})

      "PUT", "/v3/payment-intent/intent-1/confirm", _ ->
        confirm_response
    end)
  end

  defp reload(payout), do: Ash.get!(Payout, payout.id, authorize?: false)

  describe "criação e confirmação" do
    test "autoriza no provedor e o job confirma de forma assíncrona", %{
      key: key,
      provider: provider
    } do
      stub_flow(ProviderStub.intent("processing", %{"id" => "intent-1"}))

      assert {:ok, payout} = Payments.create_payout(@params, actor: key)
      assert payout.status == :authorized
      assert payout.key == "12345678909"
      assert payout.provider_id == provider.id
      assert payout.provider_ref == "intent-1"
      assert payout.fee_cents == 50
      assert payout.receiver["name"] == "Fulano de Tal"

      assert_received {:provider_request, "POST", "/v3/payment-intent/pix/key", body}
      assert body["external_id"] == payout.id
      assert body["idempotency_key"] == payout.id
      assert body["key"] == "12345678909"

      AshOban.Test.schedule_and_run_triggers({Payout, :confirm})

      assert reload(payout).status == :processing

      assert_received {:provider_request, "PUT", "/v3/payment-intent/intent-1/confirm",
                       %{"async" => true}}
    end

    test "recusa ao criar a intenção deixa failed com o código", %{key: key} do
      ProviderStub.stub(fn "POST", _, _ ->
        ProviderStub.business_error("Chave PIX não encontrada", "key")
      end)

      assert {:ok, payout} = Payments.create_payout(@params, actor: key)
      assert payout.status == :failed
      assert payout.failure_code == "key"
      assert payout.failure_reason =~ "Chave PIX não encontrada"
    end

    test "recusa definitiva na confirmação marca failed", %{key: key} do
      stub_flow(ProviderStub.business_error("Saldo insuficiente para realizar o pagamento."))
      {:ok, payout} = Payments.create_payout(@params, actor: key)

      AshOban.Test.schedule_and_run_triggers({Payout, :confirm})

      reloaded = reload(payout)
      assert reloaded.status == :failed
      assert reloaded.failure_reason =~ "Saldo insuficiente"
    end

    test "erro temporário na confirmação mantém autorizado para nova tentativa", %{key: key} do
      stub_flow({503, %{"message" => "Upstream provider failed"}})
      {:ok, payout} = Payments.create_payout(@params, actor: key)

      AshOban.Test.schedule_and_run_triggers({Payout, :confirm})

      assert reload(payout).status == :authorized
    end
  end

  describe "sincronização" do
    test "pagamento em processamento há mais de 2 min é consultado no provedor", %{key: key} do
      stub_flow(ProviderStub.intent("processing", %{"id" => "intent-1"}))
      {:ok, payout} = Payments.create_payout(@params, actor: key)
      AshOban.Test.schedule_and_run_triggers({Payout, :confirm})

      Repo.query!("update payouts set updated_at = now() - interval '5 minutes' where id = $1", [
        Ecto.UUID.dump!(payout.id)
      ])

      ProviderStub.stub(fn "GET", "/v3/payment-intent/intent-1", _ ->
        ProviderStub.intent("completed", %{
          "id" => "intent-1",
          "receiverInfo" => %{"endToEndId" => "E999"}
        })
      end)

      AshOban.Test.schedule_and_run_triggers({Payout, :sync})

      reloaded = reload(payout)
      assert reloaded.status == :completed
      assert reloaded.end_to_end_id == "E999"
      assert reloaded.completed_at
    end

    test "processamento recente não é consultado", %{key: key} do
      stub_flow(ProviderStub.intent("processing", %{"id" => "intent-1"}))
      {:ok, payout} = Payments.create_payout(@params, actor: key)
      AshOban.Test.schedule_and_run_triggers({Payout, :confirm})

      AshOban.Test.schedule_and_run_triggers({Payout, :sync})
      refute_received {:provider_request, "GET", _, _}
      assert reload(payout).status == :processing
    end
  end

  describe "validações e permissões" do
    test "chave Pix inválida para o tipo é recusada", %{key: key} do
      for {type, value} <- [cpf: "123", email: "sem-arroba", phone: "11999999999", evp: "abc"] do
        assert {:error, error} =
                 Payments.create_payout(%{@params | key_type: type, key: value}, actor: key)

        assert %{"key" => _} = Web.ErrorTranslator.to_map(error)
      end
    end

    test "idempotência por external_id compara valor e chave", %{key: key} do
      stub_flow(ProviderStub.intent("processing", %{"id" => "intent-1"}))
      params = Map.put(@params, :external_id, "saque-1")

      {:ok, first} = Payments.create_payout(params, actor: key)
      assert {:ok, %{id: id}} = Payments.create_payout(params, actor: key)
      assert id == first.id

      assert {:error, _} =
               Payments.create_payout(%{params | key: "98765432100"}, actor: key)
    end

    test "quem só lê não cria pagamento e cliente não vê pagamento de outro", %{key: key} do
      stub_flow(ProviderStub.intent("processing", %{"id" => "intent-1"}))
      {:ok, payout} = Payments.create_payout(@params, actor: key)

      viewer = user_fixture("merchant_viewer")
      assert {:error, %Ash.Error.Forbidden{}} = Payments.create_payout(@params, actor: viewer)
      assert Payments.list_payouts!(actor: viewer) == []
      assert {:error, _} = Payments.get_payout(payout.id, actor: viewer)
    end
  end
end
