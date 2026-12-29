defmodule Core.Accounts.MerchantUsersTest do
  use Core.DataCase, async: true

  alias Core.Accounts

  defp attrs(role_key, extra \\ %{}) do
    n = System.unique_integer([:positive])

    Map.merge(
      %{
        name: "Pessoa #{n}",
        email: "p#{n}@example.com",
        password: "12345678",
        role_id: role(role_key).id
      },
      extra
    )
  end

  test "papel de cliente exige cliente e papel da plataforma não aceita cliente" do
    admin = user_fixture("platform_admin")
    merchant = merchant_fixture()

    assert {:error, error} = Accounts.create_user(attrs("merchant_viewer"), actor: admin)
    assert %{"merchant_id" => _} = Web.ErrorTranslator.to_map(error)

    assert {:error, error} =
             Accounts.create_user(attrs("platform_operator", %{merchant_id: merchant.id}),
               actor: admin
             )

    assert %{"role_id" => _} = Web.ErrorTranslator.to_map(error)

    assert {:ok, user} =
             Accounts.create_user(attrs("merchant_viewer", %{merchant_id: merchant.id}),
               actor: admin
             )

    assert user.merchant_id == merchant.id
  end

  describe "admin de cliente" do
    setup do
      merchant_admin = user_fixture("merchant_admin")
      %{merchant_admin: merchant_admin, other: merchant_fixture()}
    end

    test "cria usuário sempre no próprio cliente, mesmo se pedir outro", ctx do
      user =
        Accounts.create_user!(attrs("merchant_viewer", %{merchant_id: ctx.other.id}),
          actor: ctx.merchant_admin
        )

      assert user.merchant_id == ctx.merchant_admin.merchant_id
    end

    test "não atribui papel da plataforma", ctx do
      assert {:error, error} =
               Accounts.create_user(attrs("platform_operator"), actor: ctx.merchant_admin)

      assert %{"role_id" => _} = Web.ErrorTranslator.to_map(error)
    end

    test "vê e altera só usuários do próprio cliente", ctx do
      colleague = user_fixture("merchant_viewer", %{merchant_id: ctx.merchant_admin.merchant_id})
      stranger = user_fixture("merchant_viewer", %{merchant_id: ctx.other.id})
      platform = user_fixture("platform_operator")

      ids = Accounts.list_users!(actor: ctx.merchant_admin) |> Enum.map(& &1.id) |> Enum.sort()
      assert ids == Enum.sort([ctx.merchant_admin.id, colleague.id])

      assert {:ok, _} =
               Accounts.update_user(colleague, %{name: "Colega"}, actor: ctx.merchant_admin)

      for target <- [stranger, platform] do
        assert {:error, %Ash.Error.Forbidden{}} =
                 Accounts.update_user(target, %{name: "Invasão"}, actor: ctx.merchant_admin)
      end
    end
  end
end
