defmodule Core.Accounts.Seeds do
  @moduledoc """
  Dados obrigatórios de acesso, idempotentes: papéis de sistema e o primeiro
  administrador (só quando ainda não existe nenhum usuário).

  Roda em `priv/repo/seeds.exs` e no `Core.Release.setup/0`.
  """
  alias Core.Accounts
  alias Core.Authz

  @platform_read ~w(dashboard.view merchants.read providers.read charges.read payouts.read
                    api_keys.read webhooks.read users.read roles.read)

  @merchant_developer ~w(dashboard.view merchants.read charges.read charges.create payouts.read
                         payouts.create api_keys.read api_keys.manage webhooks.read webhooks.manage)

  @merchant_viewer ~w(dashboard.view merchants.read charges.read payouts.read)

  @doc "Definição dos papéis de sistema."
  def system_roles do
    [
      %{
        key: "platform_admin",
        name: "Administrador da plataforma",
        scope: :platform,
        permissions: Authz.allowed_for(:platform)
      },
      %{
        key: "platform_operator",
        name: "Operador da plataforma",
        scope: :platform,
        permissions: @platform_read
      },
      %{
        key: "merchant_admin",
        name: "Administrador do cliente",
        scope: :merchant,
        permissions: Authz.allowed_for(:merchant)
      },
      %{
        key: "merchant_developer",
        name: "Desenvolvedor do cliente",
        scope: :merchant,
        permissions: @merchant_developer
      },
      %{
        key: "merchant_viewer",
        name: "Leitura do cliente",
        scope: :merchant,
        permissions: @merchant_viewer
      }
    ]
  end

  @doc "Cria/atualiza os papéis de sistema e o admin inicial."
  def run(opts \\ []) do
    roles = Map.new(system_roles(), &{&1.key, Accounts.seed_role!(&1, authorize?: false)})
    maybe_create_admin(roles["platform_admin"], opts)
    roles
  end

  defp maybe_create_admin(role, opts) do
    email = opts[:admin_email] || System.get_env("ADMIN_EMAIL")
    password = opts[:admin_password] || System.get_env("ADMIN_PASSWORD")

    cond do
      Ash.exists?(Accounts.User, authorize?: false) ->
        :exists

      is_nil(email) or is_nil(password) ->
        :skipped

      true ->
        Accounts.create_user!(
          %{name: "Administrador", email: email, password: password, role_id: role.id},
          authorize?: false
        )
    end
  end
end
