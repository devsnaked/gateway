defmodule Web.ListSearchPanelTest do
  use Web.ConnCase, async: true

  alias Core.ProviderStub
  alias Core.Webhooks.WebhookDelivery

  setup do
    ProviderStub.stub(fn
      "POST", "/v3/cashin/qrcode/dynamic/cob/" <> txid, _ -> ProviderStub.qrcode(txid)
      "POST", "/v3/payment-intent/pix/key", _ -> ProviderStub.intent("PENDING")
    end)

    mine = merchant_fixture(%{name: "Loja Azul"})
    other = merchant_fixture(%{name: "Loja Verde"})

    for merchant <- [mine, other] do
      provider = provider_fixture(%{name: "Provedor #{merchant.name}"})
      route_fixture(merchant, provider, :pix_in)
      route_fixture(merchant, provider, :pix_out)
    end

    %{mine: mine, other: other, admin: log_in(build_conn(), user_fixture("platform_admin"))}
  end

  defp key(merchant) do
    {:ok, key} =
      Core.Merchants.ApiKeys.authenticate(api_key_fixture(merchant).__metadata__.secret)

    key
  end

  defp charge(merchant, attrs) do
    {:ok, charge} =
      Core.Payments.create_charge(Map.put(attrs, :amount_cents, 1000), actor: key(merchant))

    charge
  end

  defp list(conn, path, prop) do
    {_page, props} = deferred(recycle(conn), path, [prop, "filters"])
    assert is_map(props["filters"])
    data = props[prop]
    if is_map(data), do: data["data"], else: data
  end

  defp names(rows, field \\ "name"), do: Enum.map(rows, & &1[field])

  describe "search_filter/3" do
    test "sem q (ou só espaços) não filtra", %{mine: mine} do
      query = Core.Merchants.Merchant

      for params <- [%{}, %{"q" => "   "}, %{"q" => nil}] do
        assert Web.Panel.search_filter(query, params, [:name]).filter == nil
      end

      assert Web.Panel.search_term(%{"q" => "  #{mine.name}  "}) == mine.name
      assert String.length(Web.Panel.search_term(%{"q" => String.duplicate("a", 300)})) == 100
    end
  end

  describe "cobranças" do
    test "q filtra por referência, txid, descrição, cliente e id", %{
      admin: conn,
      mine: mine,
      other: other
    } do
      first = charge(mine, %{external_id: "pedido-1", description: "Camiseta"})
      second = charge(other, %{external_id: "pedido-2", description: "Caneca"})

      assert [%{"externalId" => "pedido-2"}] = list(conn, "/charges?q=PEDIDO-2", "charges")
      assert [%{"externalId" => "pedido-1"}] = list(conn, "/charges?q=camis", "charges")
      assert [%{"externalId" => "pedido-2"}] = list(conn, "/charges?q=verde", "charges")
      assert [%{"id" => id}] = list(conn, "/charges?q=#{first.txid}", "charges")
      assert id == first.id
      assert [%{"id" => id}] = list(conn, "/charges?q=#{second.id}", "charges")
      assert id == second.id
      assert length(list(conn, "/charges?q=pedido", "charges")) == 2
    end

    test "curinga é literal", %{admin: conn, mine: mine} do
      charge(mine, %{external_id: "pedido-1"})
      charge(mine, %{external_id: "100%off"})

      assert [%{"externalId" => "100%off"}] = list(conn, "/charges?q=%25", "charges")
      assert list(conn, "/charges?q=_", "charges") == []
      assert list(conn, "/charges?q=pedido%5C", "charges") == []
    end

    test "usuário de cliente buscando o nome de outro cliente não vê nada", %{
      conn: conn,
      mine: mine,
      other: other
    } do
      charge(mine, %{external_id: "meu"})
      charge(other, %{external_id: "dele"})
      conn = log_in(conn, user_fixture("merchant_viewer", %{merchant_id: mine.id}))

      assert list(conn, "/charges?q=#{URI.encode_www_form(other.name)}", "charges") == []
      assert list(conn, "/charges?q=dele", "charges") == []
      assert [%{"externalId" => "meu"}] = list(conn, "/charges?q=loja", "charges")
    end
  end

  test "pagamentos: q filtra por chave, referência e cliente", %{
    admin: conn,
    mine: mine,
    other: other
  } do
    for {merchant, ref, pix_key} <- [
          {mine, "saque-1", "a@pix.com"},
          {other, "saque-2", "b@pix.com"}
        ] do
      {:ok, _} =
        Core.Payments.create_payout(
          %{amount_cents: 300, key_type: :email, key: pix_key, external_id: ref},
          actor: key(merchant)
        )
    end

    assert [%{"externalId" => "saque-1"}] = list(conn, "/payouts?q=a%40pix", "payouts")
    assert [%{"externalId" => "saque-2"}] = list(conn, "/payouts?q=saque-2", "payouts")
    assert [%{"externalId" => "saque-2"}] = list(conn, "/payouts?q=verde", "payouts")
  end

  test "clientes: q filtra por nome, email e documento (com ou sem máscara)", %{
    admin: conn,
    mine: mine
  } do
    assert ["Loja Azul"] = names(list(conn, "/merchants?q=azul", "merchants"))
    assert ["Loja Azul"] = names(list(conn, "/merchants?q=#{mine.email}", "merchants"))

    <<a::binary-2, b::binary-3, c::binary-3, d::binary-4, e::binary-2>> = mine.document
    masked = URI.encode_www_form("#{a}.#{b}.#{c}/#{d}-#{e}")
    assert ["Loja Azul"] = names(list(conn, "/merchants?q=#{masked}", "merchants"))
  end

  test "provedores: q filtra por nome", %{admin: conn} do
    assert ["Provedor Loja Verde"] = names(list(conn, "/providers?q=verde", "providers"))
  end

  test "chaves de API: q filtra por nome, prefixo e cliente", %{
    admin: conn,
    mine: mine,
    other: other
  } do
    api_key_fixture(mine, %{name: "Loja virtual"})
    other_key = api_key_fixture(other, %{name: "ERP"})

    assert ["Loja virtual"] = names(list(conn, "/api-keys?q=virtual", "apiKeys"))
    assert ["ERP"] = names(list(conn, "/api-keys?q=#{other_key.prefix}", "apiKeys"))
    assert conn |> list("/api-keys?q=verde", "apiKeys") |> Enum.all?(&(&1["name"] == "ERP"))
  end

  test "webhooks: uma busca filtra endpoints e entregas", %{
    admin: conn,
    mine: mine,
    other: other
  } do
    endpoint = webhook_endpoint_fixture(mine, %{url: "https://azul.example.com/hooks"})
    other_endpoint = webhook_endpoint_fixture(other, %{url: "https://verde.example.com/hooks"})

    for {ep, error} <- [{endpoint, "HTTP 500"}, {other_endpoint, "timeout"}] do
      Ash.Seed.seed!(WebhookDelivery, %{
        merchant_id: ep.merchant_id,
        webhook_endpoint_id: ep.id,
        event_id: Ecto.UUID.generate(),
        event_type: "charge.paid",
        payload: %{},
        status: :failed,
        attempts: 1,
        last_error: error
      })
    end

    {_page, props} = deferred(recycle(conn), "/webhooks?q=azul", ["endpoints", "deliveries"])
    assert [%{"url" => "https://azul.example.com/hooks"}] = props["endpoints"]
    assert [%{"lastError" => "HTTP 500"}] = props["deliveries"]["data"]

    {_page, props} = deferred(recycle(conn), "/webhooks?q=timeout", ["endpoints", "deliveries"])
    assert props["endpoints"] == []
    assert [%{"lastError" => "timeout"}] = props["deliveries"]["data"]
  end

  test "usuários: q filtra por nome e email; cliente não acha usuário de outro", %{
    conn: conn,
    admin: admin,
    mine: mine,
    other: other
  } do
    user_fixture("merchant_viewer", %{merchant_id: mine.id, name: "Ana Azul"})

    user_fixture("merchant_viewer", %{
      merchant_id: other.id,
      name: "Bia Verde",
      email: "bia@x.com"
    })

    assert ["Ana Azul"] = names(list(admin, "/users?q=ana", "users"))
    assert ["Bia Verde"] = names(list(admin, "/users?q=BIA%40X", "users"))

    conn = log_in(conn, user_fixture("merchant_admin", %{merchant_id: mine.id}))
    assert list(conn, "/users?q=bia", "users") == []
  end

  test "papéis: q filtra por nome e descrição", %{admin: conn} do
    custom_role(:merchant, [], %{name: "Financeiro Xyz", description: "Concilia"})

    assert ["Financeiro Xyz"] = names(list(conn, "/roles?q=xyz", "roles"))
    assert ["Financeiro Xyz"] = names(list(conn, "/roles?q=concilia", "roles"))
  end
end
