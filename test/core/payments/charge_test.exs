defmodule Core.Payments.ChargeTest do
  use Core.DataCase, async: true

  alias Core.Payments
  alias Core.Payments.Charge
  alias Core.ProviderStub

  setup do
    merchant = merchant_fixture()
    sandbox = provider_fixture(%{environment: :sandbox})
    production = provider_fixture(%{environment: :production})
    route_fixture(merchant, sandbox, :pix_in)
    route_fixture(merchant, production, :pix_in)

    {:ok, key} =
      Core.Merchants.ApiKeys.authenticate(api_key_fixture(merchant).__metadata__.secret)

    %{merchant: merchant, sandbox: sandbox, production: production, key: key}
  end

  defp stub_qrcode do
    ProviderStub.stub(fn "POST", "/v3/cashin/qrcode/dynamic/cob/" <> txid, _ ->
      ProviderStub.qrcode(txid)
    end)
  end

  describe "criação" do
    test "chave de teste emite o QR no provedor sandbox", %{key: key, sandbox: sandbox} do
      stub_qrcode()

      assert {:ok, charge} =
               Payments.create_charge(
                 %{
                   amount_cents: 2590,
                   description: "Pedido 42",
                   payer: %{"name" => "Ana", "document" => "123.456.789-09"}
                 },
                 actor: key
               )

      assert charge.status == :pending
      assert charge.mode == :test
      assert charge.provider_id == sandbox.id
      assert String.length(charge.txid) == 32
      assert charge.pix_copy_paste =~ charge.txid
      assert charge.expires_at

      assert_received {:provider_request, "POST", path, body}
      assert path == "/v3/cashin/qrcode/dynamic/cob/#{charge.txid}"
      assert body["valor"]["original"] == 2590
      assert body["devedor"]["documento"] == "12345678909"
    end

    test "chave live usa o provedor de produção", %{merchant: merchant, production: production} do
      stub_qrcode()

      {:ok, live} =
        Core.Merchants.ApiKeys.authenticate(
          api_key_fixture(merchant, %{mode: :live}).__metadata__.secret
        )

      assert {:ok, %{mode: :live, provider_id: id}} =
               Payments.create_charge(%{amount_cents: 100}, actor: live)

      assert id == production.id
    end

    test "chave de teste não escolhe modo live", %{key: key} do
      stub_qrcode()

      assert {:ok, %{mode: :test}} =
               Payments.create_charge(%{amount_cents: 100, mode: :live}, actor: key)
    end

    test "usuário do painel escolhe o modo" do
      stub_qrcode()
      developer = user_fixture("merchant_developer")
      route_fixture(developer.merchant, provider_fixture(%{environment: :production}), :pix_in)

      assert {:ok, %{mode: :live}} =
               Payments.create_charge(%{amount_cents: 100, mode: :live}, actor: developer)
    end

    test "sem rota para o cliente não cria nada" do
      merchant = merchant_fixture()

      {:ok, key} =
        Core.Merchants.ApiKeys.authenticate(api_key_fixture(merchant).__metadata__.secret)

      assert {:error, error} = Payments.create_charge(%{amount_cents: 100}, actor: key)

      assert %{"base" => "nenhum provedor disponível para esta operação"} =
               Web.ErrorTranslator.to_map(error)

      assert Payments.list_charges!(actor: key) == []
    end

    test "recusa do provedor deixa a cobrança failed com o motivo", %{key: key} do
      ProviderStub.stub(fn "POST", _, _ ->
        ProviderStub.business_error("chave is required", "chave")
      end)

      assert {:ok, charge} = Payments.create_charge(%{amount_cents: 100}, actor: key)
      assert charge.status == :failed
      assert charge.failure_reason =~ "chave is required"
    end

    test "pagador inválido e valor zero são recusados", %{key: key} do
      assert {:error, error} =
               Payments.create_charge(
                 %{amount_cents: 100, payer: %{"name" => "Ana", "document" => "111"}},
                 actor: key
               )

      assert %{"payer" => _} = Web.ErrorTranslator.to_map(error)
      assert {:error, _} = Payments.create_charge(%{amount_cents: 0}, actor: key)
    end

    test "quem só lê não cria cobrança" do
      viewer = user_fixture("merchant_viewer")

      assert {:error, %Ash.Error.Forbidden{}} =
               Payments.create_charge(%{amount_cents: 100}, actor: viewer)
    end
  end

  describe "idempotência por external_id" do
    test "repetir devolve a mesma cobrança sem chamar o provedor de novo", %{key: key} do
      stub_qrcode()

      assert {:ok, first} =
               Payments.create_charge(%{amount_cents: 500, external_id: "pedido-1"}, actor: key)

      assert {:ok, again} =
               Payments.create_charge(%{"amount_cents" => 500, "external_id" => "pedido-1"},
                 actor: key
               )

      assert again.id == first.id
      assert_received {:provider_request, "POST", _, _}
      refute_received {:provider_request, "POST", _, _}
    end

    test "mesmo external_id com outro valor é conflito", %{key: key} do
      stub_qrcode()
      {:ok, _} = Payments.create_charge(%{amount_cents: 500, external_id: "pedido-2"}, actor: key)

      assert {:error, error} =
               Payments.create_charge(%{amount_cents: 501, external_id: "pedido-2"}, actor: key)

      assert %{"external_id" => _} = Web.ErrorTranslator.to_map(error)
    end

    test "external_id é por cliente", %{key: key} do
      stub_qrcode()
      other = merchant_fixture()
      route_fixture(other, provider_fixture(), :pix_in)

      {:ok, other_key} =
        Core.Merchants.ApiKeys.authenticate(api_key_fixture(other).__metadata__.secret)

      {:ok, mine} =
        Payments.create_charge(%{amount_cents: 500, external_id: "pedido-3"}, actor: key)

      {:ok, theirs} =
        Payments.create_charge(%{amount_cents: 500, external_id: "pedido-3"}, actor: other_key)

      assert mine.id != theirs.id
    end
  end

  describe "isolamento" do
    test "cliente não lê cobrança de outro", %{key: key} do
      stub_qrcode()
      {:ok, charge} = Payments.create_charge(%{amount_cents: 100}, actor: key)
      stranger = user_fixture("merchant_admin")

      assert Payments.list_charges!(actor: stranger) == []
      assert {:error, _} = Payments.get_charge(charge.id, actor: stranger)
      assert {:ok, _} = Payments.get_charge(charge.id, actor: user_fixture("platform_operator"))
    end
  end

  describe "expiração (AshOban)" do
    defp expired_charge(key) do
      stub_qrcode()
      {:ok, charge} = Payments.create_charge(%{amount_cents: 700}, actor: key)

      Repo.query!("update charges set expires_at = now() - interval '1 minute' where id = $1", [
        Ecto.UUID.dump!(charge.id)
      ])

      charge
    end

    test "vencida e ainda ativa no provedor vira expired", %{key: key} do
      charge = expired_charge(key)

      ProviderStub.stub(fn "GET", "/v3/cashin/qrcode/dynamic/cob/" <> txid, _ ->
        ProviderStub.qrcode(txid, "ATIVA")
      end)

      assert %{success: 2} = AshOban.Test.schedule_and_run_triggers({Charge, :expire})
      assert Ash.get!(Charge, charge.id, authorize?: false).status == :expired
    end

    test "vencida mas paga no provedor (webhook perdido) vira paid", %{key: key} do
      charge = expired_charge(key)

      ProviderStub.stub(fn "GET", "/v3/cashin/qrcode/dynamic/cob/" <> txid, _ ->
        ProviderStub.qrcode(txid, "CONCLUIDA")
      end)

      AshOban.Test.schedule_and_run_triggers({Charge, :expire})
      reloaded = Ash.get!(Charge, charge.id, authorize?: false)

      assert reloaded.status == :paid
      assert reloaded.paid_amount_cents == 700
    end

    test "cobrança dentro do prazo não é tocada", %{key: key} do
      stub_qrcode()
      {:ok, charge} = Payments.create_charge(%{amount_cents: 700}, actor: key)

      AshOban.Test.schedule_and_run_triggers({Charge, :expire})
      assert Ash.get!(Charge, charge.id, authorize?: false).status == :pending
    end
  end

  describe "transições" do
    test "pago → devolvido; devolvido não volta a pago; usuário não dispara transição", %{
      key: key
    } do
      stub_qrcode()
      {:ok, charge} = Payments.create_charge(%{amount_cents: 700}, actor: key)

      paid =
        charge
        |> Ash.Changeset.for_update(:mark_paid, %{paid_amount_cents: 700, end_to_end_id: "E1"},
          authorize?: false
        )
        |> Ash.update!()

      assert paid.status == :paid and paid.paid_at

      refunded =
        paid |> Ash.Changeset.for_update(:mark_refunded, %{}, authorize?: false) |> Ash.update!()

      assert refunded.status == :refunded

      assert {:error, _} =
               refunded
               |> Ash.Changeset.for_update(:mark_paid, %{}, authorize?: false)
               |> Ash.update()

      admin = user_fixture("platform_admin")

      assert {:error, %Ash.Error.Forbidden{}} =
               charge |> Ash.Changeset.for_update(:mark_paid, %{}, actor: admin) |> Ash.update()
    end
  end
end
