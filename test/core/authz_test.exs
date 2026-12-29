defmodule Core.AuthzTest do
  use Core.DataCase, async: true

  alias Core.Authz

  describe "catálogo" do
    test "permissões exclusivas da plataforma não existem no escopo de cliente" do
      merchant = Authz.allowed_for(:merchant)

      for permission <-
            ~w(providers.read providers.manage routing.manage roles.read roles.manage merchants.manage) do
        refute permission in merchant
        assert permission in Authz.allowed_for(:platform)
      end
    end

    test "chaves de API só recebem permissões de integração permitidas a clientes" do
      assert Authz.api_key_permissions() -- Authz.allowed_for(:merchant) == []
    end
  end

  describe "ator" do
    test "usuário ativo herda permissões e escopo do papel" do
      user = user_fixture("platform_operator")

      assert Authz.scope(user) == :platform
      assert Authz.can?(user, "charges.read")
      refute Authz.can?(user, "charges.create")
      assert Authz.merchant_id(user) == nil
    end

    test "usuário inativo, sem papel carregado ou ator nulo não tem permissão" do
      user = user_fixture("platform_admin")

      for actor <- [%{user | active: false}, %{user | role: %Ash.NotLoaded{}}, nil] do
        assert Authz.permissions(actor) == []
        assert Authz.scope(actor) == nil
        refute Authz.can?(actor, "dashboard.view")
      end
    end
  end
end
