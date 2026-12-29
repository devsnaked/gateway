defmodule Core.Merchants.ApiKeyTest do
  use Core.DataCase, async: true

  alias Core.Merchants
  alias Core.Merchants.ApiKeys

  setup do
    developer = user_fixture("merchant_developer")
    %{developer: developer, merchant: developer.merchant}
  end

  describe "criação" do
    test "devolve o segredo uma vez e guarda só hash e prefixo", %{developer: developer} do
      key =
        Merchants.create_api_key!(
          %{name: "Loja virtual", mode: :live, permissions: ["charges.create", "charges.read"]},
          actor: developer
        )

      secret = key.__metadata__.secret
      assert "gw_live_" <> rest = secret
      assert byte_size(rest) == 32
      assert String.starts_with?(secret, key.prefix)
      assert key.secret_hash == ApiKeys.hash(secret)

      [row] =
        Repo.query!("select secret_hash, prefix from api_keys where id = $1", [
          Ecto.UUID.dump!(key.id)
        ]).rows

      refute Enum.any?(row, &(&1 == secret))

      reloaded = Ash.get!(Merchants.ApiKey, key.id, actor: developer)
      refute Map.has_key?(reloaded.__metadata__, :secret)
    end

    test "fica no cliente do ator, mesmo pedindo outro", %{developer: developer} do
      other = merchant_fixture()

      key =
        Merchants.create_api_key!(
          %{name: "Chave X", permissions: ["charges.read"], merchant_id: other.id},
          actor: developer
        )

      assert key.merchant_id == developer.merchant_id
    end

    test "recusa permissões fora do catálogo de integração ou vazias", %{developer: developer} do
      for permissions <- [["users.manage"], []] do
        assert {:error, error} =
                 Merchants.create_api_key(%{name: "Chave X", permissions: permissions},
                   actor: developer
                 )

        assert %{"permissions" => _} = Web.ErrorTranslator.to_map(error)
      end
    end

    test "quem só lê não cria chave" do
      viewer = user_fixture("merchant_viewer")

      assert {:error, %Ash.Error.Forbidden{}} =
               Merchants.create_api_key(%{name: "Chave X", permissions: ["charges.read"]},
                 actor: viewer
               )
    end
  end

  describe "autenticação" do
    test "segredo válido vira ator com as permissões da chave", %{merchant: merchant} do
      key = api_key_fixture(merchant, %{permissions: ["charges.read"]})

      assert {:ok, actor} = ApiKeys.authenticate(key.__metadata__.secret)
      assert actor.id == key.id
      assert Core.Authz.scope(actor) == :merchant
      assert Core.Authz.merchant_id(actor) == merchant.id
      assert Core.Authz.permissions(actor) == ["charges.read"]
      assert actor.last_used_at
    end

    test "segredo errado, malformado ou revogado não autentica", %{
      developer: developer,
      merchant: merchant
    } do
      key = api_key_fixture(merchant)

      assert {:error, :invalid_api_key} = ApiKeys.authenticate(key.__metadata__.secret <> "x")
      assert {:error, :invalid_api_key} = ApiKeys.authenticate("Bearer qualquer")
      assert {:error, :invalid_api_key} = ApiKeys.authenticate(nil)

      Merchants.revoke_api_key!(key, actor: developer)
      assert {:error, :invalid_api_key} = ApiKeys.authenticate(key.__metadata__.secret)
    end
  end

  describe "isolamento" do
    test "cliente não lista nem revoga chave de outro", %{developer: developer} do
      foreign = api_key_fixture(merchant_fixture())
      mine = api_key_fixture(developer.merchant)

      assert [%{id: id}] = Merchants.list_api_keys!(actor: developer)
      assert id == mine.id

      assert {:error, %Ash.Error.Forbidden{}} =
               Merchants.revoke_api_key(foreign, actor: developer)
    end

    test "chave de API como ator só enxerga o próprio cliente" do
      merchant = merchant_fixture()
      key = api_key_fixture(merchant)
      merchant_fixture()

      assert {:ok, actor} = ApiKeys.authenticate(key.__metadata__.secret)
      assert Merchants.list_api_keys!(actor: actor) == []
      assert Merchants.list_merchants!(actor: actor) == []
    end
  end
end
