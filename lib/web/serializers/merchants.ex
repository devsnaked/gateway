defmodule Web.Serializers.Merchants do
  @moduledoc """
  Clientes e rotas de processamento para o painel.

  O documento sai só com dígitos (o front formata). As contagens da lista
  (usuários e chaves de API ativas) vêm agrupadas numa consulta por tabela,
  só para os clientes da página — que o ator já pode ler.
  """
  import Ecto.Query

  alias Core.Providers.Adapters

  @spec merchants([struct()]) :: [map()]
  def merchants(merchants) do
    ids = Enum.map(merchants, & &1.id)
    users = count_by_merchant("users", ids)
    api_keys = count_by_merchant("api_keys", ids, &where(&1, [r], is_nil(r.revoked_at)))

    Enum.map(merchants, fn merchant ->
      merchant
      |> merchant()
      |> Map.put(:users_count, Map.get(users, merchant.id, 0))
      |> Map.put(:api_keys_count, Map.get(api_keys, merchant.id, 0))
    end)
  end

  @spec merchant(struct()) :: map()
  def merchant(merchant) do
    %{
      id: merchant.id,
      name: merchant.name,
      document: merchant.document,
      email: to_string(merchant.email),
      status: merchant.status,
      created_at: merchant.inserted_at,
      updated_at: merchant.updated_at
    }
  end

  @doc "Rotas com o provedor já carregado."
  @spec routes([struct()]) :: [map()]
  def routes(routes) do
    Enum.map(routes, fn route ->
      %{
        id: route.id,
        method: route.method,
        priority: route.priority,
        active: route.active,
        provider: %{
          id: route.provider.id,
          name: route.provider.name,
          environment: route.provider.environment,
          active: route.provider.active
        }
      }
    end)
  end

  @doc "Provedores para o select de rotas, com os métodos que o adapter suporta."
  @spec provider_options([struct()]) :: [map()]
  def provider_options(providers) do
    Enum.map(providers, fn provider ->
      %{
        id: provider.id,
        name: provider.name,
        environment: provider.environment,
        methods: Adapters.fetch!(provider.kind).methods()
      }
    end)
  end

  defp count_by_merchant(table, ids, scope \\ & &1)
  defp count_by_merchant(_table, [], _scope), do: %{}

  defp count_by_merchant(table, ids, scope) do
    from(r in table,
      where: r.merchant_id in type(^ids, {:array, Ecto.UUID}),
      group_by: r.merchant_id,
      select: {type(r.merchant_id, Ecto.UUID), count()}
    )
    |> scope.()
    |> Core.Repo.all()
    |> Map.new()
  end
end
