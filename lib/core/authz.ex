defmodule Core.Authz do
  @moduledoc """
  Modelo de regras e permissões (RBAC) do gateway.

  Toda autorização passa por aqui: as policies dos recursos usam os checks
  `Core.Authz.Checks.Can` e `Core.Authz.Checks.CanAccess`, que perguntam
  a este módulo o que o ator pode fazer.

  ## Atores

    * `Core.Accounts.User` com o `role` carregado: as permissões vêm do papel.
      O escopo do papel decide o alcance: `:platform` enxerga todos os clientes;
      `:merchant` só os dados do próprio cliente (`merchant_id` do usuário).
    * Chave de API de um cliente (`Core.Merchants.ApiKey`): sempre escopo
      `:merchant`, com as permissões gravadas na própria chave.

  Ator sem papel carregado, inativo ou desconhecido não tem permissão nenhuma
  (falha fechada).

  ## Catálogo

  Cada permissão declara em quais escopos pode existir. Papéis de cliente não
  podem receber permissões exclusivas da plataforma, e chaves de API só aceitam
  as permissões de integração (`api_key_permissions/0`).
  """

  @both [:platform, :merchant]

  @catalog [
    {"dashboard.view", @both},
    {"merchants.read", @both},
    {"merchants.manage", [:platform]},
    {"providers.read", [:platform]},
    {"providers.manage", [:platform]},
    {"routing.manage", [:platform]},
    {"charges.read", @both},
    {"charges.create", @both},
    {"payouts.read", @both},
    {"payouts.create", @both},
    {"api_keys.read", @both},
    {"api_keys.manage", @both},
    {"webhooks.read", @both},
    {"webhooks.manage", @both},
    {"users.read", @both},
    {"users.manage", @both},
    {"roles.read", [:platform]},
    {"roles.manage", [:platform]}
  ]

  @api_key_permissions ~w(charges.read charges.create payouts.read payouts.create)

  @type scope :: :platform | :merchant

  @doc "Todas as permissões conhecidas, na ordem do catálogo."
  @spec all() :: [String.t()]
  def all, do: Enum.map(@catalog, &elem(&1, 0))

  @doc "Permissões que um papel do escopo pode ter."
  @spec allowed_for(scope()) :: [String.t()]
  def allowed_for(scope) do
    for {permission, scopes} <- @catalog, scope in scopes, do: permission
  end

  @doc "Permissões que uma chave de API pode ter."
  @spec api_key_permissions() :: [String.t()]
  def api_key_permissions, do: @api_key_permissions

  @doc "Catálogo serializável (para a tela de papéis)."
  @spec catalog() :: [%{name: String.t(), scopes: [scope()]}]
  def catalog, do: Enum.map(@catalog, fn {name, scopes} -> %{name: name, scopes: scopes} end)

  @doc "Permissões efetivas do ator (vazio se o ator não é válido)."
  @spec permissions(term()) :: [String.t()]
  def permissions(actor) do
    case actor_info(actor) do
      {_scope, permissions, _merchant_id} -> permissions
      nil -> []
    end
  end

  @doc "Escopo do ator, ou `nil` quando não há ator válido."
  @spec scope(term()) :: scope() | nil
  def scope(actor) do
    case actor_info(actor) do
      {scope, _permissions, _merchant_id} -> scope
      nil -> nil
    end
  end

  @doc "Cliente ao qual o ator está restrito (`nil` para a plataforma)."
  @spec merchant_id(term()) :: Ecto.UUID.t() | nil
  def merchant_id(actor) do
    case actor_info(actor) do
      {_scope, _permissions, merchant_id} -> merchant_id
      nil -> nil
    end
  end

  # Ator válido: {escopo, permissões, cliente}. Usuário precisa estar ativo com
  # o papel carregado; usuário de cliente e chave de API precisam do cliente
  # carregado e ativo; chave revogada não vale.
  defp actor_info(%Core.Accounts.User{
         active: true,
         role: %Core.Accounts.Role{scope: :platform} = role
       }),
       do: {:platform, role.permissions, nil}

  defp actor_info(%Core.Accounts.User{
         active: true,
         role: %Core.Accounts.Role{scope: :merchant} = role,
         merchant: %{status: :active, id: merchant_id}
       }),
       do: {:merchant, role.permissions, merchant_id}

  defp actor_info(%Core.Merchants.ApiKey{
         revoked_at: nil,
         permissions: permissions,
         merchant: %{status: :active, id: merchant_id}
       }),
       do: {:merchant, permissions, merchant_id}

  defp actor_info(_), do: nil

  @doc "O ator tem a permissão?"
  @spec can?(term(), String.t()) :: boolean()
  def can?(actor, permission), do: permission in permissions(actor)
end
