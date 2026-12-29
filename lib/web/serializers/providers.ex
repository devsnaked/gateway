defmodule Web.Serializers.Providers do
  @moduledoc """
  Provedores para o painel (só plataforma).

  Credenciais nunca saem daqui em claro: a tela recebe só o resumo de
  `Core.Providers.credential_summary/1` (valor dos campos não secretos e
  `set` para os secretos).
  """
  alias Core.Providers.Adapters

  @doc "Tipos de provedor com os campos de credencial e os métodos do adapter."
  @spec kinds() :: [map()]
  def kinds do
    for kind <- Enum.sort(Adapters.kinds()) do
      adapter = Adapters.fetch!(kind)

      %{
        kind: kind,
        fields: Enum.map(adapter.fields(), &field/1),
        methods: adapter.methods()
      }
    end
  end

  @doc "Lista com o número de rotas de cada provedor (carregadas de uma vez)."
  @spec records([struct()]) :: [map()]
  def records(providers) do
    providers
    |> Ash.load!(:merchant_providers, authorize?: false)
    |> Enum.map(&Map.put(base(&1), :routes_count, length(&1.merchant_providers)))
  end

  @doc "Detalhe: dados, resumo das credenciais, métodos e rotas (clientes que usam o provedor)."
  @spec record(struct()) :: map()
  def record(provider) do
    # Quem lê o provedor pode ver quais clientes o usam, mesmo sem `merchants.read`.
    provider = Ash.load!(provider, [merchant_providers: :merchant], authorize?: false)

    routes =
      provider.merchant_providers
      |> Enum.sort_by(&{&1.merchant.name, &1.method, &1.priority})
      |> Enum.map(fn route ->
        %{
          id: route.id,
          merchant: %{id: route.merchant.id, name: route.merchant.name},
          method: route.method,
          priority: route.priority,
          active: route.active
        }
      end)

    provider
    |> base()
    |> Map.merge(%{
      routes_count: length(routes),
      routes: routes,
      methods: Core.Providers.adapter(provider).methods(),
      credentials: Enum.map(Core.Providers.credential_summary(provider), &credential/1)
    })
  end

  defp base(provider) do
    %{
      id: provider.id,
      name: provider.name,
      kind: provider.kind,
      environment: provider.environment,
      active: provider.active,
      last_checked_at: provider.last_checked_at,
      last_check_error: provider.last_check_error,
      inserted_at: provider.inserted_at
    }
  end

  defp field(field), do: %{key: field.key, secret: field.secret?, required: field.required?}

  defp credential(summary) do
    summary
    |> Map.take([:key, :value])
    |> Map.merge(%{secret: summary.secret?, required: summary.required?, set: summary.set?})
  end
end
