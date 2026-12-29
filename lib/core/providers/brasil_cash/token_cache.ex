defmodule Core.Providers.BrasilCash.TokenCache do
  @moduledoc """
  Cache dos tokens Bearer da BrasilCash (válidos por 24h) numa tabela ETS.

  A chave inclui o provedor, o ambiente e um hash das credenciais: trocar as
  credenciais invalida o token antigo naturalmente. O token é considerado
  vencido alguns minutos antes da validade real.
  """
  use GenServer

  @table __MODULE__
  @safety_margin_seconds 300

  def start_link(_opts), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  @impl true
  def init(nil) do
    :ets.new(@table, [:named_table, :public, :set, read_concurrency: true])
    {:ok, nil}
  end

  @spec key(map()) :: term()
  def key(config),
    do: {config.provider_id, config.environment, :erlang.phash2(config.credentials)}

  @spec get(term()) :: {:ok, String.t()} | :miss
  def get(key) do
    case :ets.lookup(@table, key) do
      [{^key, token, expires_at}] ->
        if DateTime.diff(expires_at, DateTime.utc_now()) > @safety_margin_seconds,
          do: {:ok, token},
          else: :miss

      [] ->
        :miss
    end
  end

  @spec put(term(), String.t(), DateTime.t()) :: :ok
  def put(key, token, expires_at) do
    :ets.insert(@table, {key, token, expires_at})
    :ok
  end

  @spec delete(term()) :: :ok
  def delete(key) do
    :ets.delete(@table, key)
    :ok
  end
end
