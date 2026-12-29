defmodule Core.Providers.ProviderTest do
  use Core.DataCase, async: true

  alias Core.Providers

  setup do
    %{admin: user_fixture("platform_admin")}
  end

  describe "credenciais" do
    test "ficam cifradas no banco e só são decifradas internamente", %{admin: admin} do
      provider =
        Providers.create_provider!(
          %{
            name: "BC Sandbox",
            kind: :brasil_cash,
            environment: :sandbox,
            credentials: brasil_cash_credentials()
          },
          actor: admin
        )

      [[encrypted]] =
        Repo.query!("select encrypted_credentials from providers where id = $1", [
          Ecto.UUID.dump!(provider.id)
        ]).rows

      refute encrypted =~ "csecret"
      refute encrypted =~ "api-pass"

      assert Providers.config(provider).credentials == brasil_cash_credentials()
      assert {:error, _} = Ash.load(provider, :credentials, actor: admin)
    end

    test "campos obrigatórios ausentes são recusados e campos desconhecidos ignorados", %{
      admin: admin
    } do
      credentials = brasil_cash_credentials() |> Map.delete("password") |> Map.put("extra", "x")

      assert {:error, error} =
               Providers.create_provider(
                 %{
                   name: "BC",
                   kind: :brasil_cash,
                   environment: :sandbox,
                   credentials: credentials
                 },
                 actor: admin
               )

      assert %{"credentials" => message} = Web.ErrorTranslator.to_map(error)
      assert message =~ "password"
    end

    test "atualizar sem reenviar segredos mantém os valores salvos", %{admin: admin} do
      provider = provider_fixture()

      updated =
        Providers.update_provider!(
          provider,
          %{credentials: %{"client_secret" => "", "password" => "  ", "username" => "novo-user"}},
          actor: admin
        )

      assert Providers.config(updated).credentials ==
               Map.put(brasil_cash_credentials(), "username", "novo-user")
    end

    test "resumo mostra campos não secretos e só indica os secretos", %{admin: _admin} do
      summary = provider_fixture() |> Providers.credential_summary() |> Map.new(&{&1.key, &1})

      assert summary["client_id"].value == "cid"
      assert summary["pix_key"].value == "11222333000181"
      assert %{secret?: true, set?: true, value: nil} = summary["client_secret"]
      assert %{secret?: true, set?: true, value: nil} = summary["password"]
    end
  end

  describe "teste de conexão" do
    test "sucesso registra a data e limpa o erro", %{admin: admin} do
      Req.Test.stub(Core.Providers.BrasilCash, fn
        %{request_path: "/gateway/auth"} = conn ->
          Req.Test.json(conn, %{
            "access_token" => "t",
            "token_type" => "Bearer",
            "expires_in" => nil
          })

        conn ->
          Req.Test.json(conn, %{"available" => 990, "blocked" => 10})
      end)

      provider = provider_fixture(%{})

      assert {:ok, %{available_cents: 990, blocked_cents: 10}} =
               Providers.check_connection(provider, admin)

      provider = Providers.get_provider!(provider.id, actor: admin)
      assert provider.last_checked_at
      assert provider.last_check_error == nil
    end

    test "falha registra o erro do provedor", %{admin: admin} do
      Req.Test.stub(Core.Providers.BrasilCash, fn conn ->
        conn
        |> Plug.Conn.put_status(401)
        |> Req.Test.json(%{
          "message" => "Invalid Username or Password",
          "parameterName" => "unauthorized"
        })
      end)

      provider = provider_fixture()

      assert {:error, %Core.Providers.Error{reason: :unauthorized}} =
               Providers.check_connection(provider, admin)

      assert Providers.get_provider!(provider.id, actor: admin).last_check_error =~
               "Invalid Username"
    end

    test "quem só lê provedores não testa conexão" do
      operator = user_fixture("platform_operator")
      provider = provider_fixture()

      Req.Test.stub(Core.Providers.BrasilCash, fn
        %{request_path: "/gateway/auth"} = conn -> Req.Test.json(conn, %{"access_token" => "t"})
        conn -> Req.Test.json(conn, %{"available" => 1, "blocked" => 0})
      end)

      assert {:error, %Ash.Error.Forbidden{}} = Providers.check_connection(provider, operator)
    end
  end

  describe "permissões" do
    test "operador lê, não cria; cliente não vê provedores nem rotas" do
      operator = user_fixture("platform_operator")
      merchant_admin = user_fixture("merchant_admin")
      provider = provider_fixture()
      route_fixture(merchant_admin.merchant, provider, :pix_in)

      assert [%{id: id}] = Providers.list_providers!(actor: operator)
      assert id == provider.id

      assert {:error, %Ash.Error.Forbidden{}} =
               Providers.create_provider(
                 %{
                   name: "X provider",
                   kind: :brasil_cash,
                   environment: :sandbox,
                   credentials: brasil_cash_credentials()
                 },
                 actor: operator
               )

      assert Providers.list_providers!(actor: merchant_admin) == []
      assert Providers.list_merchant_providers!(actor: merchant_admin) == []
    end
  end
end
