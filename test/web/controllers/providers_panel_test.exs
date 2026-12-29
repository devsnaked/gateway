defmodule Web.ProvidersPanelTest do
  use Web.ConnCase, async: true

  alias Core.ProviderStub

  setup do
    provider = provider_fixture(%{name: "BrasilCash Teste"})
    merchant = merchant_fixture(%{name: "Loja Rota"})
    route_fixture(merchant, provider, :pix_in, %{priority: 2})

    %{provider: provider, merchant: merchant}
  end

  # Props da página como o front recebe (chaves string, camelCase).
  defp page_props(conn), do: conn |> inertia_props() |> Jason.encode!() |> Jason.decode!()

  defp missing_errors(conn, path) do
    conn |> recycle() |> get(path) |> inertia_errors()
  end

  describe "lista" do
    test "provedores chegam como deferred prop, com os tipos e campos", %{conn: conn} do
      conn = log_in(conn, user_fixture("platform_operator"))

      {page, props} = deferred(conn, "/providers", ["providers"])

      assert inertia_component(page) == "Providers/Index"
      assert "providers" in inertia_deferred_props(page)["default"]
      refute Map.has_key?(page_props(page), "providers")

      assert [
               %{
                 "name" => "BrasilCash Teste",
                 "kind" => "brasil_cash",
                 "environment" => "sandbox",
                 "active" => true,
                 "lastCheckedAt" => nil,
                 "lastCheckError" => nil,
                 "routesCount" => 1
               }
             ] = props["providers"]

      assert [%{"kind" => "brasil_cash", "fields" => fields, "methods" => methods}] =
               page_props(page)["kinds"]

      assert %{"key" => "client_secret", "secret" => true, "required" => true} in fields
      assert %{"key" => "client_id", "secret" => false, "required" => true} in fields
      assert methods == ["pix_in", "pix_out"]
    end

    test "usuário de cliente recebe 403", %{conn: conn} do
      conn = conn |> log_in(user_fixture("merchant_admin")) |> get("/providers")
      assert conn.status == 403
    end
  end

  describe "detalhe" do
    test "traz dados, credenciais sem segredos e rotas", %{
      conn: conn,
      provider: provider,
      merchant: merchant
    } do
      conn = log_in(conn, user_fixture("platform_operator"))

      {page, props} = deferred(conn, "/providers/#{provider.id}", ["provider"])

      assert inertia_component(page) == "Providers/Show"
      assert page_props(page)["checkResult"] == nil

      detail = props["provider"]
      assert detail["id"] == provider.id

      credentials = Map.new(detail["credentials"], &{&1["key"], &1})
      assert %{"value" => "cid", "secret" => false, "set" => true} = credentials["client_id"]
      assert %{"value" => nil, "secret" => true, "set" => true} = credentials["client_secret"]

      assert [
               %{
                 "merchant" => %{"id" => merchant_id, "name" => "Loja Rota"},
                 "method" => "pix_in",
                 "priority" => 2
               }
             ] = detail["routes"]

      assert merchant_id == merchant.id

      for secret <- ~w(csecret api-pass whsec_provedor) do
        refute page.resp_body =~ secret
        refute Jason.encode!(props) =~ secret
      end
    end

    test "provedor inexistente é 404", %{conn: conn} do
      conn = log_in(conn, user_fixture("platform_operator"))

      assert get(conn, "/providers/#{Ecto.UUID.generate()}").status == 404
      assert get(recycle(conn), "/providers/nao-existe").status == 404
    end
  end

  describe "criação e edição" do
    test "admin cria provedor", %{conn: conn} do
      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> post("/providers", %{
          "name" => "BrasilCash Novo",
          "kind" => "brasil_cash",
          "environment" => "production",
          "active" => true,
          "credentials" => brasil_cash_credentials()
        })

      assert redirected_to(conn) == "/providers"

      assert [created] =
               Core.Providers.list_providers!(authorize?: false)
               |> Enum.filter(&(&1.name == "BrasilCash Novo"))

      assert created.environment == :production
      assert Core.Providers.config(created).credentials["password"] == "api-pass"
    end

    test "campos obrigatórios ausentes voltam como erro em credentials", %{conn: conn} do
      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> post("/providers", %{
          "name" => "Incompleto",
          "kind" => "brasil_cash",
          "environment" => "sandbox",
          "credentials" => %{"client_id" => "cid"}
        })

      assert redirected_to(conn) == "/providers"
      assert %{"credentials" => message} = missing_errors(conn, "/providers")
      assert message =~ "client_secret"
    end

    test "segredo em branco no update mantém o valor salvo", %{conn: conn, provider: provider} do
      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> patch("/providers/#{provider.id}", %{
          "name" => "BrasilCash Renomeado",
          "active" => false,
          "credentials" => %{"client_id" => "cid-novo", "client_secret" => "", "password" => ""}
        })

      assert redirected_to(conn) == "/providers/#{provider.id}"

      updated = Core.Providers.get_provider!(provider.id, authorize?: false)
      assert updated.name == "BrasilCash Renomeado"
      refute updated.active

      credentials = Core.Providers.config(updated).credentials
      assert credentials["client_id"] == "cid-novo"
      assert credentials["client_secret"] == "csecret"
      assert credentials["password"] == "api-pass"
    end

    test "operador sem providers.manage recebe 403 no create, update e check", %{
      conn: conn,
      provider: provider
    } do
      conn = log_in(conn, user_fixture("platform_operator"))

      attrs = %{
        "name" => "Proibido",
        "kind" => "brasil_cash",
        "environment" => "sandbox",
        "credentials" => brasil_cash_credentials()
      }

      assert post(conn, "/providers", attrs).status == 403
      assert patch(recycle(conn), "/providers/#{provider.id}", %{"name" => "X"}).status == 403
      assert post(recycle(conn), "/providers/#{provider.id}/check").status == 403

      refute Enum.any?(
               Core.Providers.list_providers!(authorize?: false),
               &(&1.name in ["Proibido", "X"])
             )
    end
  end

  describe "testar conexão" do
    test "sucesso mostra o saldo uma vez no detalhe", %{conn: conn, provider: provider} do
      ProviderStub.stub(fn "GET", "/v3/account/balance", _ ->
        %{"available" => 12_345, "blocked" => 678}
      end)

      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> post("/providers/#{provider.id}/check")

      assert redirected_to(conn) == "/providers/#{provider.id}"

      conn = conn |> recycle() |> get("/providers/#{provider.id}")

      assert page_props(conn)["checkResult"] == %{
               "ok" => true,
               "availableCents" => 12_345,
               "blockedCents" => 678
             }

      assert page_props(conn |> recycle() |> get("/providers/#{provider.id}"))["checkResult"] ==
               nil

      updated = Core.Providers.get_provider!(provider.id, authorize?: false)
      assert updated.last_checked_at
      assert updated.last_check_error == nil
    end

    test "falha 401 mostra o erro", %{conn: conn, provider: provider} do
      ProviderStub.stub(fn "GET", "/v3/account/balance", _ ->
        {401, %{"message" => "invalid credentials", "statusCode" => 401}}
      end)

      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> post("/providers/#{provider.id}/check")

      assert redirected_to(conn) == "/providers/#{provider.id}"

      conn = conn |> recycle() |> get("/providers/#{provider.id}")
      assert %{"ok" => false, "error" => error} = page_props(conn)["checkResult"]
      assert error =~ "invalid credentials"

      updated = Core.Providers.get_provider!(provider.id, authorize?: false)
      assert updated.last_check_error =~ "unauthorized"
    end
  end
end
