defmodule Core.Providers.Adapters do
  @moduledoc "Registro dos tipos de provedor suportados e seus adapters."

  @adapters %{brasil_cash: Core.Providers.BrasilCash}

  @doc "Tipos de provedor disponíveis."
  @spec kinds() :: [atom()]
  def kinds, do: Map.keys(@adapters)

  @spec fetch!(atom()) :: module()
  def fetch!(kind), do: Map.fetch!(@adapters, kind)
end
