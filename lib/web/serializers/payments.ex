defmodule Web.Serializers.Payments do
  @moduledoc """
  Cobranças e pagamentos para o painel: a representação pública mais o
  cliente e, só para a plataforma, o provedor que processou.

  O nome do cliente e do provedor vêm de uma carga interna: quem já pode ver
  a operação pode ver de quem ela é, mesmo sem `merchants.read`.
  """
  alias Core.Payments.Public

  @spec records([struct()], term()) :: [map()]
  def records(records, actor) do
    platform? = Core.Authz.scope(actor) == :platform
    load = if platform?, do: [:merchant, :provider], else: [:merchant]

    records
    |> Ash.load!(load, authorize?: false)
    |> Enum.map(fn record ->
      record
      |> Public.data()
      |> Map.put(:merchant, %{id: record.merchant.id, name: record.merchant.name})
      |> Map.put(:provider, if(platform?, do: provider(record.provider)))
    end)
  end

  @spec record(struct(), term()) :: map()
  def record(record, actor), do: [record] |> records(actor) |> hd()

  defp provider(provider),
    do: %{id: provider.id, name: provider.name, environment: provider.environment}
end
