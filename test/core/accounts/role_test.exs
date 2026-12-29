defmodule Core.Accounts.RoleTest do
  use Core.DataCase, async: true

  alias Core.Accounts

  test "o seed é idempotente e mantém os papéis de sistema" do
    first = Accounts.Seeds.run()
    second = Accounts.Seeds.run()

    assert Map.keys(first) |> Enum.sort() ==
             ~w(merchant_admin merchant_developer merchant_viewer platform_admin platform_operator)

    for {key, role} <- first, do: assert(second[key].id == role.id)
    assert Enum.all?(Map.values(first), & &1.system?)
  end

  describe "criação" do
    setup do
      %{admin: user_fixture("platform_admin")}
    end

    test "admin cria papel com permissões do escopo", %{admin: admin} do
      role =
        Accounts.create_role!(
          %{name: "Suporte", scope: :platform, permissions: ~w(charges.read payouts.read)},
          actor: admin
        )

      refute role.system?
      assert role.permissions == ~w(charges.read payouts.read)
    end

    test "recusa permissão da plataforma em papel de cliente", %{admin: admin} do
      assert {:error, error} =
               Accounts.create_role(
                 %{
                   name: "Cliente+",
                   scope: :merchant,
                   permissions: ~w(charges.read providers.manage)
                 },
                 actor: admin
               )

      assert %{"permissions" => message} = Web.ErrorTranslator.to_map(error)
      assert message =~ "providers.manage"
    end

    test "recusa permissão inexistente", %{admin: admin} do
      assert {:error, _} =
               Accounts.create_role(
                 %{name: "X", scope: :platform, permissions: ~w(tudo.liberado)},
                 actor: admin
               )
    end

    test "quem não tem roles.manage não cria papel" do
      operator = user_fixture("platform_operator")

      assert {:error, %Ash.Error.Forbidden{}} =
               Accounts.create_role(%{name: "Suporte", scope: :platform, permissions: []},
                 actor: operator
               )
    end
  end

  describe "papéis de sistema" do
    test "não podem ser alterados nem removidos" do
      admin = user_fixture("platform_admin")
      role = role("merchant_viewer")

      assert {:error, _} = Accounts.update_role(role, %{name: "Outro"}, actor: admin)
      assert {:error, _} = Accounts.destroy_role(role, actor: admin)
    end
  end

  test "papel com usuários não pode ser removido" do
    admin = user_fixture("platform_admin")
    role = custom_role(:platform, ~w(dashboard.view))
    user_fixture(role)

    assert {:error, error} = Accounts.destroy_role(role, actor: admin)
    assert Web.ErrorTranslator.to_map(error) |> Map.values() |> Enum.any?(&(&1 =~ "usuários"))
  end

  describe "leitura" do
    test "operador da plataforma vê todos os papéis" do
      operator = user_fixture("platform_operator")
      assert length(Accounts.list_roles!(actor: operator)) == 5
    end

    test "admin de cliente vê só papéis de cliente (os que pode atribuir)" do
      merchant_admin = user_fixture("merchant_admin")
      roles = Accounts.list_roles!(actor: merchant_admin)

      assert Enum.map(roles, & &1.key) |> Enum.sort() ==
               ~w(merchant_admin merchant_developer merchant_viewer)
    end

    test "usuário sem permissão de papéis ou usuários não vê nenhum" do
      viewer = user_fixture("merchant_viewer")
      assert Accounts.list_roles!(actor: viewer) == []
    end
  end
end
