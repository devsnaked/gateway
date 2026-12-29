defmodule Web.PaymentsPanelTest do
  use Web.ConnCase, async: true

  alias Core.ProviderStub

  setup do
    ProviderStub.stub(fn
      "POST", "/v3/cashin/qrcode/dynamic/cob/" <> txid, _ -> ProviderStub.qrcode(txid)
      "POST", "/v3/payment-intent/pix/key", _ -> ProviderStub.intent("PENDING")
    end)

    mine = merchant_fixture(%{name: "Loja Minha"})
    other = merchant_fixture(%{name: "Loja Outra"})

    for merchant <- [mine, other] do
      provider = provider_fixture(%{name: "BC #{merchant.name}"})
      route_fixture(merchant, provider, :pix_in)
      route_fixture(merchant, provider, :pix_out)
    end

    charge = create_charge(mine, 1000)
    create_charge(other, 2000)

    {:ok, payout} =
      Core.Payments.create_payout(%{amount_cents: 300, key_type: :evp, key: Ecto.UUID.generate()},
        actor: key(mine)
      )

    %{mine: mine, other: other, charge: charge, payout: payout}
  end

  defp key(merchant) do
    {:ok, key} =
      Core.Merchants.ApiKeys.authenticate(api_key_fixture(merchant).__metadata__.secret)

    key
  end

  defp create_charge(merchant, amount) do
    {:ok, charge} = Core.Payments.create_charge(%{amount_cents: amount}, actor: key(merchant))
    charge
  end

  describe "cobranças" do
    test "lista chega como deferred prop; cliente vê só as próprias e sem provedor", %{
      conn: conn,
      mine: mine
    } do
      user = user_fixture("merchant_viewer", %{merchant_id: mine.id})
      conn = log_in(conn, user)

      {page, props} = deferred(conn, "/charges", ["charges"])

      assert inertia_component(page) == "Charges/Index"

      assert "charges" in Map.keys(
               inertia_deferred_props(page)["default"]
               |> Map.new(&{&1, true})
             )

      assert [%{"merchant" => %{"name" => "Loja Minha"}, "provider" => nil}] =
               props["charges"]["data"]
    end

    test "plataforma vê todos, com provedor, e filtra por cliente e status", %{
      conn: conn,
      mine: mine
    } do
      conn = log_in(conn, user_fixture("platform_operator"))

      {_page, props} = deferred(conn, "/charges", ["charges", "merchants"])
      assert length(props["charges"]["data"]) == 2
      assert Enum.all?(props["charges"]["data"], &match?(%{"provider" => %{"name" => _}}, &1))
      assert Enum.map(props["merchants"], & &1["name"]) == ["Loja Minha", "Loja Outra"]

      {_page, props} = deferred(recycle(conn), "/charges?merchant_id=#{mine.id}", ["charges"])
      assert [%{"amountCents" => 1000}] = props["charges"]["data"]

      {_page, props} = deferred(recycle(conn), "/charges?status=paid", ["charges"])
      assert props["charges"]["data"] == []
    end

    test "detalhe de cobrança de outro cliente é 404", %{conn: conn, other: other} do
      other_charge = create_charge(other, 500)
      user = user_fixture("merchant_viewer")

      conn = conn |> log_in(user) |> get("/charges/#{other_charge.id}")
      assert conn.status == 404
      assert inertia_component(conn) == "Error"
    end

    test "detalhe traz a cobrança via deferred prop", %{conn: conn, charge: charge, mine: mine} do
      conn = log_in(conn, user_fixture("merchant_viewer", %{merchant_id: mine.id}))

      {page, props} = deferred(conn, "/charges/#{charge.id}", ["charge"])
      assert inertia_component(page) == "Charges/Show"
      assert props["charge"]["id"] == charge.id
      assert props["charge"]["txid"] == charge.txid
    end

    test "sem charges.read a página é 403", %{conn: conn} do
      conn =
        conn
        |> log_in(user_fixture(custom_role(:platform, ~w(dashboard.view))))
        |> get("/charges")

      assert conn.status == 403
    end
  end

  describe "pagamentos" do
    test "lista e detalhe por deferred props", %{conn: conn, payout: payout, mine: mine} do
      conn = log_in(conn, user_fixture("merchant_viewer", %{merchant_id: mine.id}))

      {_page, props} = deferred(conn, "/payouts", ["payouts"])
      assert [%{"id" => id}] = props["payouts"]["data"]
      assert id == payout.id

      {_page, props} = deferred(recycle(conn), "/payouts/#{payout.id}", ["payout"])
      assert props["payout"]["keyType"] == "evp"
    end
  end

  describe "dashboard" do
    test "indicadores restritos ao cliente do usuário", %{conn: conn, mine: mine} do
      conn = log_in(conn, user_fixture("merchant_viewer", %{merchant_id: mine.id}))

      {page, props} = deferred(conn, "/dashboard", ["stats", "recent"])
      assert inertia_component(page) == "Dashboard/Index"
      assert props["stats"]["charges"]["count"] == 1
      assert props["stats"]["payouts"]["count"] == 1
      assert [%{"amountCents" => 1000}] = props["recent"]["charges"]
    end

    test "sem permissão de pagamentos o bloco vem vazio", %{conn: conn} do
      role = custom_role(:platform, ~w(dashboard.view charges.read))
      conn = log_in(conn, user_fixture(role))

      {_page, props} = deferred(conn, "/dashboard", ["stats", "recent"])
      assert props["stats"]["charges"]["count"] == 2
      assert props["stats"]["payouts"] == nil
      assert props["recent"]["payouts"] == nil
    end

    test "série diária soma só o concluído do cliente, com um ponto por dia", %{
      conn: conn,
      mine: mine,
      charge: charge
    } do
      charge
      |> Ash.Changeset.for_update(:mark_paid, %{paid_amount_cents: 1000}, authorize?: false)
      |> Ash.update!()

      conn = log_in(conn, user_fixture("merchant_viewer", %{merchant_id: mine.id}))
      {_page, props} = deferred(conn, "/dashboard", ["series", "stats"])

      assert length(props["series"]) == 30
      assert props["series"] |> Enum.map(& &1["chargesCents"]) |> Enum.sum() == 1000
      assert props["series"] |> Enum.map(& &1["payoutsCents"]) |> Enum.sum() == 0
      assert List.last(props["series"])["date"] =~ ~r/^\d{4}-\d{2}-\d{2}$/
      assert props["stats"]["charges"]["doneAmountCents"] == 1000
    end

    test "variação usa o período anterior", %{conn: conn, mine: mine, charge: charge} do
      charge
      |> Ash.Changeset.for_update(:mark_paid, %{paid_amount_cents: 1000}, authorize?: false)
      |> Ash.update!()

      old = create_charge(mine, 400)
      old |> Ash.Changeset.for_update(:mark_paid, %{}, authorize?: false) |> Ash.update!()

      Core.Repo.query!(
        "update charges set inserted_at = now() - interval '45 days' where id = $1",
        [
          Ecto.UUID.dump!(old.id)
        ]
      )

      conn = log_in(conn, user_fixture("merchant_viewer", %{merchant_id: mine.id}))
      {_page, props} = deferred(conn, "/dashboard", ["stats"])

      assert props["stats"]["charges"]["doneAmountCents"] == 1000
      assert props["stats"]["charges"]["previousDoneAmountCents"] == 400
    end
  end
end
