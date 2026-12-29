defmodule Core.Accounts.UserTest do
  use Core.DataCase, async: true

  alias Core.Accounts

  describe "sign_in/2" do
    test "autentica com email e senha e carrega o papel" do
      user = user_fixture("platform_operator", %{email: "Op@Example.com"})

      assert {:ok, signed} = Accounts.sign_in("op@example.com", password())
      assert signed.id == user.id
      assert signed.role.key == "platform_operator"
      assert is_binary(signed.__metadata__.token)
    end

    test "recusa senha errada e email desconhecido" do
      user_fixture("platform_admin", %{email: "a@example.com"})

      assert {:error, :invalid_credentials} = Accounts.sign_in("a@example.com", "errada-123")
      assert {:error, :invalid_credentials} = Accounts.sign_in("x@example.com", password())
    end

    test "recusa usuário inativo" do
      user_fixture("platform_admin", %{email: "off@example.com", active: false})
      assert {:error, :invalid_credentials} = Accounts.sign_in("off@example.com", password())
    end
  end

  describe "criação de usuário" do
    test "admin cria usuário e a senha fica só como hash" do
      admin = user_fixture("platform_admin")

      user =
        Accounts.create_user!(
          %{
            name: "Ana",
            email: "ana@example.com",
            password: "12345678",
            role_id: role("platform_operator").id
          },
          actor: admin
        )

      assert user.hashed_password =~ "$2b$"
      assert {:ok, _} = Accounts.sign_in("ana@example.com", "12345678")
    end

    test "senha curta é recusada" do
      admin = user_fixture("platform_admin")

      assert {:error, error} =
               Accounts.create_user(
                 %{
                   name: "Ana",
                   email: "ana@example.com",
                   password: "123",
                   role_id: role("platform_operator").id
                 },
                 actor: admin
               )

      assert Map.has_key?(Web.ErrorTranslator.to_map(error), "password")
    end

    test "quem não tem users.manage não cria usuário" do
      operator = user_fixture("platform_operator")

      assert {:error, %Ash.Error.Forbidden{}} =
               Accounts.create_user(
                 %{
                   name: "Bruno",
                   email: "b@example.com",
                   password: "12345678",
                   role_id: role("platform_operator").id
                 },
                 actor: operator
               )
    end

    test "não atribui papel com permissões que o ator não tem (escalonamento)" do
      manager = user_fixture(custom_role(:platform, ~w(users.read users.manage)))

      assert {:error, error} =
               Accounts.create_user(
                 %{
                   name: "C",
                   email: "c@example.com",
                   password: "12345678",
                   role_id: role("platform_admin").id
                 },
                 actor: manager
               )

      assert %{"role_id" => _} = Web.ErrorTranslator.to_map(error)
    end
  end

  describe "atualização" do
    test "admin desativa outro usuário e ele perde o acesso" do
      admin = user_fixture("platform_admin")
      user = user_fixture("platform_operator", %{email: "d@example.com"})

      Accounts.update_user!(user, %{active: false}, actor: admin)
      assert {:error, :invalid_credentials} = Accounts.sign_in("d@example.com", password())
    end

    test "ninguém desativa a si mesmo nem troca o próprio papel" do
      admin = user_fixture("platform_admin")

      assert {:error, _} = Accounts.update_user(admin, %{active: false}, actor: admin)

      assert {:error, _} =
               Accounts.update_user(admin, %{role_id: role("platform_operator").id}, actor: admin)
    end

    test "admin redefine a senha de outro usuário" do
      admin = user_fixture("platform_admin")
      user = user_fixture("platform_operator", %{email: "e@example.com"})

      Accounts.set_user_password!(user, "nova-senha-1", actor: admin)
      assert {:ok, _} = Accounts.sign_in("e@example.com", "nova-senha-1")
    end

    test "usuário troca a própria senha informando a atual" do
      user = user_fixture("merchant_viewer", %{email: "f@example.com"})

      assert {:error, _} =
               Accounts.change_password(
                 user,
                 %{
                   current_password: "errada-000",
                   password: "outra-senha-1",
                   password_confirmation: "outra-senha-1"
                 },
                 actor: user
               )

      Accounts.change_password!(
        user,
        %{
          current_password: password(),
          password: "outra-senha-1",
          password_confirmation: "outra-senha-1"
        },
        actor: user
      )

      assert {:ok, _} = Accounts.sign_in("f@example.com", "outra-senha-1")
    end
  end

  describe "leitura" do
    test "com users.read na plataforma vê todos; sem ela só a si mesmo" do
      operator = user_fixture("platform_operator")
      viewer = user_fixture("merchant_viewer")

      ids = Accounts.list_users!(actor: operator) |> Enum.map(& &1.id)
      assert operator.id in ids and viewer.id in ids

      assert [%{id: id}] = Accounts.list_users!(actor: viewer)
      assert id == viewer.id
    end
  end
end
