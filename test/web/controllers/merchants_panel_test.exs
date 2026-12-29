defmodule Web.MerchantsPanelTest do
  use Web.ConnCase, async: true

  setup do
    mine = merchant_fixture(%{name: "Loja Minha"})
    other = merchant_fixture(%{name: "Loja Outra"})
    provider = provider_fixture(%{name: "BC Sandbox"})
    route = route_fixture(mine, provider, :pix_in)

    %{mine: mine, other: other, provider: provider, route: route}
  end

  # Erros do formulário ficam na sessão após o redirect; a próxima página os mostra.
  defp errors_after_redirect(conn) do
    path = redirected_to(conn)
    conn |> recycle() |> get(path) |> inertia_errors()
  end

  describe "listagem" do
    test "plataforma recebe os clientes via deferred prop, com contagens", %{
      conn: conn,
      mine: mine
    } do
      user_fixture("merchant_viewer", %{merchant_id: mine.id})
      conn = log_in(conn, user_fixture("platform_operator"))

      {page, props} = deferred(conn, "/merchants", ["merchants"])

      assert inertia_component(page) == "Merchants/Index"
      assert "merchants" in inertia_deferred_props(page)["default"]

      names = Enum.map(props["merchants"]["data"], & &1["name"])
      assert "Loja Minha" in names
      assert "Loja Outra" in names

      row = Enum.find(props["merchants"]["data"], &(&1["id"] == mine.id))
      assert row["document"] == mine.document
      assert row["status"] == "active"
      assert row["usersCount"] == 1
      assert row["apiKeysCount"] == 0
      assert props["merchants"]["hasMore"] == false
    end

    test "usuário de cliente é levado ao próprio detalhe", %{conn: conn, mine: mine} do
      conn =
        conn
        |> log_in(user_fixture("merchant_viewer", %{merchant_id: mine.id}))
        |> get("/merchants")

      assert redirected_to(conn) == "/merchants/#{mine.id}"
    end

    test "sem merchants.read a página é 403", %{conn: conn} do
      conn =
        conn
        |> log_in(user_fixture(custom_role(:platform, ~w(dashboard.view))))
        |> get("/merchants")

      assert conn.status == 403
    end
  end

  describe "detalhe" do
    test "cliente vê o próprio cliente e não recebe rotas", %{conn: conn, mine: mine} do
      conn = log_in(conn, user_fixture("merchant_viewer", %{merchant_id: mine.id}))

      {page, props} = deferred(conn, "/merchants/#{mine.id}", ["merchant"])

      assert inertia_component(page) == "Merchants/Show"
      assert props["merchant"]["name"] == "Loja Minha"

      deferred_props = inertia_deferred_props(page)["default"]
      assert "merchant" in deferred_props
      refute "routes" in deferred_props
      refute "providers" in deferred_props

      {_page, props} =
        deferred(recycle(conn), "/merchants/#{mine.id}", ["merchant", "routes", "providers"])

      refute Map.has_key?(props, "routes")
      refute Map.has_key?(props, "providers")
    end

    test "cliente de outro é 404", %{conn: conn, other: other} do
      conn =
        conn
        |> log_in(user_fixture("merchant_viewer"))
        |> get("/merchants/#{other.id}")

      assert conn.status == 404
      assert inertia_component(conn) == "Error"
    end

    test "id inexistente ou inválido é 404", %{conn: conn} do
      conn = log_in(conn, user_fixture("platform_operator"))

      assert get(conn, "/merchants/#{Ecto.UUID.generate()}").status == 404
      assert get(recycle(conn), "/merchants/nao-e-uuid").status == 404
    end

    test "plataforma recebe rotas e provedores com métodos", %{
      conn: conn,
      mine: mine,
      provider: provider,
      route: route
    } do
      conn = log_in(conn, user_fixture("platform_operator"))

      {_page, props} =
        deferred(conn, "/merchants/#{mine.id}", ["merchant", "routes", "providers"])

      assert [
               %{
                 "id" => route_id,
                 "method" => "pix_in",
                 "priority" => 1,
                 "active" => true,
                 "provider" => %{"name" => "BC Sandbox", "environment" => "sandbox"}
               }
             ] = props["routes"]

      assert route_id == route.id

      option = Enum.find(props["providers"], &(&1["id"] == provider.id))
      assert option["methods"] == ["pix_in", "pix_out"]
    end
  end

  describe "cadastro" do
    test "admin cria cliente", %{conn: conn} do
      conn = log_in(conn, user_fixture("platform_admin"))

      conn =
        post(conn, "/merchants", %{
          "name" => "Loja Nova",
          "document" => "11.222.333/0001-81",
          "email" => "nova@example.com"
        })

      assert redirected_to(conn) == "/merchants"

      assert {:ok, [merchant]} =
               Core.Merchants.list_merchants(
                 query: [filter: [name: "Loja Nova"]],
                 authorize?: false
               )

      assert merchant.document == "11222333000181"
    end

    test "documento inválido volta com erro no campo", %{conn: conn} do
      conn = log_in(conn, user_fixture("platform_admin"))

      conn =
        post(conn, "/merchants", %{
          "name" => "Loja Nova",
          "document" => "123",
          "email" => "nova@example.com"
        })

      assert redirected_to(conn) == "/merchants"
      assert %{"document" => message} = errors_after_redirect(conn)
      assert is_binary(message)
    end

    test "operador sem merchants.manage recebe 403", %{conn: conn} do
      conn =
        conn
        |> log_in(user_fixture("platform_operator"))
        |> post("/merchants", %{
          "name" => "Loja Nova",
          "document" => "11222333000181",
          "email" => "nova@example.com"
        })

      assert conn.status == 403
    end

    test "admin edita nome e email; documento não muda", %{conn: conn, mine: mine} do
      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> patch("/merchants/#{mine.id}", %{
          "name" => "Loja Renomeada",
          "email" => "novo@example.com",
          "document" => "11222333000181"
        })

      assert redirected_to(conn) == "/merchants/#{mine.id}"

      {:ok, merchant} = Core.Merchants.get_merchant(mine.id, authorize?: false)
      assert merchant.name == "Loja Renomeada"
      assert to_string(merchant.email) == "novo@example.com"
      assert merchant.document == mine.document
    end

    test "admin suspende e reativa", %{conn: conn, mine: mine} do
      conn = log_in(conn, user_fixture("platform_admin"))

      assert conn |> post("/merchants/#{mine.id}/suspend") |> redirected_to() ==
               "/merchants/#{mine.id}"

      assert {:ok, %{status: :suspended}} =
               Core.Merchants.get_merchant(mine.id, authorize?: false)

      assert conn |> recycle() |> post("/merchants/#{mine.id}/activate") |> redirected_to() ==
               "/merchants/#{mine.id}"

      assert {:ok, %{status: :active}} = Core.Merchants.get_merchant(mine.id, authorize?: false)
    end

    test "operador não suspende", %{conn: conn, mine: mine} do
      conn =
        conn
        |> log_in(user_fixture("platform_operator"))
        |> post("/merchants/#{mine.id}/suspend")

      assert conn.status == 403
      assert {:ok, %{status: :active}} = Core.Merchants.get_merchant(mine.id, authorize?: false)
    end
  end

  describe "rotas" do
    test "admin cria, atualiza e exclui", %{conn: conn, mine: mine, provider: provider} do
      conn = log_in(conn, user_fixture("platform_admin"))

      conn =
        post(conn, "/merchants/#{mine.id}/routes", %{
          "provider_id" => provider.id,
          "method" => "pix_out",
          "priority" => "5",
          "active" => true
        })

      assert redirected_to(conn) == "/merchants/#{mine.id}"

      route = find_route(mine, :pix_out)
      assert route.provider_id == provider.id
      assert route.priority == 5
      assert route.active

      conn =
        conn
        |> recycle()
        |> patch("/routes/#{route.id}", %{"priority" => 2, "active" => false})

      assert redirected_to(conn) == "/merchants/#{mine.id}"
      assert %{priority: 2, active: false} = find_route(mine, :pix_out)

      conn = conn |> recycle() |> delete("/routes/#{route.id}")
      assert redirected_to(conn) == "/merchants/#{mine.id}"
      assert find_route(mine, :pix_out) == nil
    end

    test "rota repetida volta com erro", %{conn: conn, mine: mine, provider: provider} do
      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> post("/merchants/#{mine.id}/routes", %{
          "provider_id" => provider.id,
          "method" => "pix_in",
          "priority" => 1
        })

      assert redirected_to(conn) == "/merchants/#{mine.id}"
      # Chaves de erro chegam camelizadas ao front, como as props.
      assert %{"merchantId" => _} = errors_after_redirect(conn)
    end

    test "operador sem routing.manage recebe 403", %{
      conn: conn,
      mine: mine,
      provider: provider,
      route: route
    } do
      conn = log_in(conn, user_fixture("platform_operator"))

      conn =
        post(conn, "/merchants/#{mine.id}/routes", %{
          "provider_id" => provider.id,
          "method" => "pix_out"
        })

      assert conn.status == 403

      assert conn |> recycle() |> patch("/routes/#{route.id}", %{"active" => false}) |> status() ==
               403

      assert conn |> recycle() |> delete("/routes/#{route.id}") |> status() == 403
      assert %{active: true} = find_route(mine, :pix_in)
      assert find_route(mine, :pix_out) == nil
    end

    test "cliente não mexe em rotas", %{conn: conn, mine: mine, route: route} do
      conn =
        conn
        |> log_in(user_fixture("merchant_admin", %{merchant_id: mine.id}))
        |> delete("/routes/#{route.id}")

      assert conn.status == 403
      assert find_route(mine, :pix_in)
    end
  end

  defp status(conn), do: conn.status

  defp find_route(merchant, method) do
    Core.Providers.list_merchant_providers!(
      query: [filter: [merchant_id: merchant.id, method: method]],
      authorize?: false
    )
    |> List.first()
  end
end
