defmodule Core.Merchants.MerchantTest do
  use Core.DataCase, async: true

  alias Core.Merchants

  describe "criação" do
    test "admin cria cliente com documento pontuado, guardado só com dígitos" do
      admin = user_fixture("platform_admin")

      merchant =
        Merchants.create_merchant!(
          %{name: "Loja A", document: "11.222.333/0001-81", email: "a@loja.com"},
          actor: admin
        )

      assert merchant.document == "11222333000181"
      assert merchant.status == :active
    end

    test "documento inválido ou repetido é recusado" do
      admin = user_fixture("platform_admin")

      assert {:error, error} =
               Merchants.create_merchant(
                 %{name: "Loja", document: "11222333000182", email: "a@loja.com"},
                 actor: admin
               )

      assert %{"document" => "deve ser um CPF ou CNPJ válido"} = Web.ErrorTranslator.to_map(error)

      merchant_fixture(%{document: "11222333000181"})

      assert {:error, _} =
               Merchants.create_merchant(
                 %{name: "Loja", document: "11222333000181", email: "b@loja.com"},
                 actor: admin
               )
    end

    test "sem merchants.manage na plataforma não cria" do
      for actor <- [user_fixture("platform_operator"), user_fixture("merchant_admin")] do
        assert {:error, %Ash.Error.Forbidden{}} =
                 Merchants.create_merchant(
                   %{name: "Loja", document: "12345678909", email: "a@loja.com"},
                   actor: actor
                 )
      end
    end
  end

  describe "leitura" do
    test "plataforma vê todos; usuário de cliente só o próprio" do
      operator = user_fixture("platform_operator")
      merchant_user = user_fixture("merchant_viewer")
      other = merchant_fixture()

      ids = Merchants.list_merchants!(actor: operator) |> Enum.map(& &1.id)
      assert merchant_user.merchant_id in ids and other.id in ids

      assert [%{id: id}] = Merchants.list_merchants!(actor: merchant_user)
      assert id == merchant_user.merchant_id
    end
  end

  describe "suspensão" do
    test "cliente suspenso perde o acesso dos usuários e das chaves; reativar devolve" do
      admin = user_fixture("platform_admin")
      merchant = merchant_fixture()
      user = user_fixture("merchant_admin", %{merchant_id: merchant.id, email: "m@loja.com"})
      key = api_key_fixture(merchant)

      Merchants.suspend_merchant!(merchant, actor: admin)

      assert {:error, :invalid_credentials} = Core.Accounts.sign_in("m@loja.com", password())
      assert {:error, :invalid_api_key} = Merchants.ApiKeys.authenticate(key.__metadata__.secret)
      assert Core.Authz.permissions(Core.Accounts.load_actor!(user)) == []

      Merchants.activate_merchant!(merchant, actor: admin)

      assert {:ok, _} = Core.Accounts.sign_in("m@loja.com", password())
      assert {:ok, _} = Merchants.ApiKeys.authenticate(key.__metadata__.secret)
    end
  end
end
