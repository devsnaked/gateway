defmodule Web.Serializers.Access do
  @moduledoc """
  Usuários e papéis para o painel. Nunca expõe o hash da senha.

  Papel e cliente do usuário vêm de uma carga interna: quem pode ver o
  usuário pode ver o papel e o cliente dele.
  """

  @spec users([struct()]) :: [map()]
  def users(users) do
    users
    |> Ash.load!([:role, :merchant], authorize?: false)
    |> Enum.map(fn user ->
      %{
        id: user.id,
        name: user.name,
        email: to_string(user.email),
        active: user.active,
        created_at: user.inserted_at,
        role: role_ref(user.role),
        merchant: if(user.merchant, do: %{id: user.merchant.id, name: user.merchant.name})
      }
    end)
  end

  @doc "Papéis completos (tela de papéis); espera `users_count` carregado."
  @spec roles([struct()]) :: [map()]
  def roles(roles) do
    Enum.map(roles, fn role ->
      role
      |> role_ref()
      |> Map.merge(%{
        description: role.description,
        permissions: role.permissions,
        system: role.system?,
        users_count: role.users_count
      })
    end)
  end

  @doc "Resumo do papel (selects e badges)."
  @spec role_ref(struct()) :: map()
  def role_ref(role), do: %{id: role.id, key: role.key, name: role.name, scope: role.scope}
end
