defmodule Web.AccessPanelTest do
  use Web.ConnCase, async: true

  setup do
    %{
      mine: merchant_fixture(%{name: "Loja Minha"}),
      other: merchant_fixture(%{name: "Loja Outra"})
    }
  end

  require Ash.Query

  defp reload_user(user), do: Ash.get!(Core.Accounts.User, user.id, authorize?: false)
  defp reload_role(role), do: Ash.get(Core.Accounts.Role, role.id, authorize?: false)

  defp user_by_email(email) do
    Core.Accounts.User
    |> Ash.Query.filter(email == ^email)
    |> Ash.read_one!(authorize?: false)
  end

  defp role_by_name(name) do
    Core.Accounts.Role
    |> Ash.Query.filter(name == ^name)
    |> Ash.read_one!(authorize?: false)
  end

  describe "usuários" do
    test "lista deferred restrita ao cliente do usuário", %{conn: conn, mine: mine, other: other} do
      admin = user_fixture("merchant_admin", %{merchant_id: mine.id})
      colleague = user_fixture("merchant_viewer", %{merchant_id: mine.id})
      user_fixture("merchant_viewer", %{merchant_id: other.id})
      user_fixture("platform_operator")

      {page, props} = deferred(log_in(conn, admin), "/users", ["users", "roles", "merchants"])

      assert inertia_component(page) == "Users/Index"
      assert ~w(merchants roles users) == Enum.sort(inertia_deferred_props(page)["default"])

      emails = Enum.map(props["users"]["data"], & &1["email"])
      assert Enum.sort(emails) == Enum.sort([to_string(admin.email), to_string(colleague.email)])

      assert Enum.all?(props["users"]["data"], &(&1["merchant"]["name"] == "Loja Minha"))

      assert [%{"role" => %{"scope" => "merchant"}, "createdAt" => _} | _] =
               props["users"]["data"]

      refute Enum.any?(props["users"]["data"], &Map.has_key?(&1, "hashedPassword"))
      assert props["merchants"] == []
    end

    test "plataforma vê todos e filtra por cliente", %{conn: conn, mine: mine, other: other} do
      mine_user = user_fixture("merchant_viewer", %{merchant_id: mine.id})
      user_fixture("merchant_viewer", %{merchant_id: other.id})
      conn = log_in(conn, user_fixture("platform_admin"))

      {_page, props} = deferred(conn, "/users", ["users", "merchants"])
      assert length(props["users"]["data"]) == 3
      assert "Loja Minha" in Enum.map(props["merchants"], & &1["name"])

      {_page, props} =
        deferred(recycle(conn), "/users?merchant_id=#{mine.id}", ["users", "filters"])

      assert props["filters"] == %{"merchantId" => mine.id}
      assert [%{"id" => id}] = props["users"]["data"]
      assert id == mine_user.id
    end

    test "papéis atribuíveis não incluem papel com permissão que o ator não tem", %{conn: conn} do
      actor_role = custom_role(:platform, ~w(dashboard.view users.read users.manage))
      small = custom_role(:platform, ~w(dashboard.view))
      big = custom_role(:platform, ~w(dashboard.view providers.read))

      conn = log_in(conn, user_fixture(actor_role))
      {_page, props} = deferred(conn, "/users", ["roles"])

      ids = Enum.map(props["roles"], & &1["id"])
      assert small.id in ids
      assert actor_role.id in ids
      refute big.id in ids
      refute role("platform_admin").id in ids
      refute role("merchant_viewer").id in ids
    end

    test "cliente só atribui papéis de cliente", %{conn: conn, mine: mine} do
      conn = log_in(conn, user_fixture("merchant_admin", %{merchant_id: mine.id}))
      {_page, props} = deferred(conn, "/users", ["roles"])

      keys = Enum.map(props["roles"], & &1["key"])
      assert "merchant_viewer" in keys
      assert "merchant_admin" in keys
      refute "platform_operator" in keys
      assert Enum.all?(props["roles"], &(&1["scope"] == "merchant"))
    end

    test "senha curta devolve erro no campo password", %{conn: conn} do
      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> post("/users", %{
          "name" => "Novo",
          "email" => "novo@example.com",
          "password" => "123",
          "role_id" => role("platform_operator").id
        })

      assert redirected_to(conn) == "/users"
      assert %{"password" => _} = inertia_errors(conn)

      assert user_by_email("novo@example.com") == nil
    end

    test "cliente cria usuário e ele fica no próprio cliente", %{
      conn: conn,
      mine: mine,
      other: other
    } do
      conn =
        conn
        |> log_in(user_fixture("merchant_admin", %{merchant_id: mine.id}))
        |> post("/users", %{
          "name" => "Colega",
          "email" => "colega@example.com",
          "password" => "senha-forte-123",
          "role_id" => role("merchant_viewer").id,
          "merchant_id" => other.id
        })

      assert redirected_to(conn) == "/users"
      assert inertia_errors(conn) == %{}

      user = user_by_email("colega@example.com")

      assert user.merchant_id == mine.id
    end

    test "plataforma cria usuário de cliente escolhendo o cliente", %{conn: conn, other: other} do
      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> post("/users", %{
          "name" => "Cliente",
          "email" => "cliente-novo@example.com",
          "password" => "senha-forte-123",
          "role_id" => role("merchant_viewer").id,
          "merchant_id" => other.id,
          "active" => true
        })

      assert inertia_errors(conn) == %{}

      user = user_by_email("cliente-novo@example.com")

      assert user.merchant_id == other.id
    end

    test "cliente sem users.read recebe 403", %{conn: conn, mine: mine} do
      conn =
        conn
        |> log_in(user_fixture("merchant_viewer", %{merchant_id: mine.id}))
        |> get("/users")

      assert conn.status == 403
      assert inertia_component(conn) == "Error"
    end

    test "operador lê usuários mas não cria", %{conn: conn} do
      conn = log_in(conn, user_fixture("platform_operator"))
      assert conn |> get("/users") |> Map.fetch!(:status) == 200

      conn =
        post(recycle(conn), "/users", %{
          "name" => "X",
          "email" => "x@example.com",
          "password" => "senha-forte-123",
          "role_id" => role("platform_operator").id
        })

      assert conn.status == 403
    end

    test "desativar o próprio usuário é recusado", %{conn: conn} do
      admin = user_fixture("platform_admin")
      conn = conn |> log_in(admin) |> patch("/users/#{admin.id}", %{"active" => false})

      assert redirected_to(conn) == "/users"
      assert %{"active" => _} = inertia_errors(conn)
      assert reload_user(admin).active
    end

    test "edita e desativa outro usuário", %{conn: conn} do
      user = user_fixture("platform_operator")

      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> patch("/users/#{user.id}", %{"name" => "Novo Nome", "active" => false})

      assert inertia_errors(conn) == %{}
      assert %{name: "Novo Nome", active: false} = reload_user(user)
    end

    test "cliente não altera usuário de outro cliente", %{conn: conn, mine: mine, other: other} do
      stranger = user_fixture("merchant_viewer", %{merchant_id: other.id})

      conn =
        conn
        |> log_in(user_fixture("merchant_admin", %{merchant_id: mine.id}))
        |> patch("/users/#{stranger.id}", %{"active" => false})

      assert conn.status == 404
      assert reload_user(stranger).active
    end

    test "redefinir senha permite login com a nova", %{conn: conn} do
      user = user_fixture("platform_operator")

      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> post("/users/#{user.id}/password", %{"password" => "nova-senha-456"})

      assert redirected_to(conn) == "/users"
      assert inertia_errors(conn) == %{}

      login = fn password ->
        build_conn()
        |> post("/login", %{"email" => to_string(user.email), "password" => password})
        |> redirected_to()
      end

      assert login.("nova-senha-456") == "/dashboard"
      assert login.(password()) == "/login"
    end
  end

  describe "papéis" do
    test "operador lê papéis mas recebe 403 ao criar", %{conn: conn} do
      user_fixture("merchant_viewer")
      conn = log_in(conn, user_fixture("platform_operator"))

      {page, props} = deferred(conn, "/roles", ["roles", "catalog"])
      assert inertia_component(page) == "Roles/Index"
      assert Enum.any?(props["catalog"], &(&1["name"] == "roles.manage"))

      viewer = Enum.find(props["roles"], &(&1["key"] == "merchant_viewer"))
      assert %{"system" => true, "scope" => "merchant", "usersCount" => count} = viewer
      assert count >= 1

      conn =
        post(recycle(conn), "/roles", %{
          "name" => "Suporte",
          "scope" => "platform",
          "permissions" => ["dashboard.view"]
        })

      assert conn.status == 403
    end

    test "cliente recebe 403 em papéis", %{conn: conn, mine: mine} do
      conn =
        conn
        |> log_in(user_fixture("merchant_admin", %{merchant_id: mine.id}))
        |> get("/roles")

      assert conn.status == 403
    end

    test "admin cria papel customizado e edita as permissões", %{conn: conn} do
      conn = log_in(conn, user_fixture("platform_admin"))

      created =
        post(conn, "/roles", %{
          "name" => "Suporte",
          "description" => "Atendimento",
          "scope" => "merchant",
          "permissions" => ["dashboard.view", "charges.read"]
        })

      assert redirected_to(created) == "/roles"
      assert inertia_errors(created) == %{}

      role = role_by_name("Suporte")
      assert %{scope: :merchant, system?: false} = role
      assert Enum.sort(role.permissions) == ["charges.read", "dashboard.view"]

      updated =
        patch(recycle(conn), "/roles/#{role.id}", %{
          "name" => "Suporte N1",
          "permissions" => ["dashboard.view", "payouts.read"]
        })

      assert inertia_errors(updated) == %{}
      assert {:ok, %{name: "Suporte N1", permissions: perms}} = reload_role(role)
      assert Enum.sort(perms) == ["dashboard.view", "payouts.read"]
    end

    test "papel de sistema não muda", %{conn: conn} do
      viewer = role("merchant_viewer")

      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> patch("/roles/#{viewer.id}", %{"permissions" => ["dashboard.view"]})

      assert redirected_to(conn) == "/roles"
      assert map_size(inertia_errors(conn)) > 0
      assert {:ok, %{permissions: perms}} = reload_role(viewer)
      assert perms == viewer.permissions
    end

    test "excluir papel com usuários é recusado; sem usuários, exclui", %{conn: conn} do
      used = custom_role(:platform, ~w(dashboard.view))
      user_fixture(used)
      unused = custom_role(:platform, ~w(dashboard.view))
      conn = log_in(conn, user_fixture("platform_admin"))

      refused = delete(conn, "/roles/#{used.id}")
      assert redirected_to(refused) == "/roles"
      assert map_size(inertia_errors(refused)) > 0
      assert {:ok, %{}} = reload_role(used)

      removed = delete(recycle(conn), "/roles/#{unused.id}")
      assert inertia_errors(removed) == %{}
      assert {:error, _} = reload_role(unused)
    end

    test "papel de cliente com permissão de plataforma é recusado", %{conn: conn} do
      conn =
        conn
        |> log_in(user_fixture("platform_admin"))
        |> post("/roles", %{
          "name" => "Invasor",
          "scope" => "merchant",
          "permissions" => ["dashboard.view", "providers.manage"]
        })

      assert %{"permissions" => _} = inertia_errors(conn)
      assert role_by_name("Invasor") == nil
    end
  end
end
