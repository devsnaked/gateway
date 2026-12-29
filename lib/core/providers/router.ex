defmodule Core.Providers.Router do
  @moduledoc """
  Escolhe o provedor de uma operação.

  Candidatos: rotas ativas do cliente para o método, com provedor ativo no
  ambiente do modo (`:live` → `:production`, `:test` → `:sandbox`), em ordem
  de prioridade (menor primeiro; empate pela rota mais antiga).
  """
  require Ash.Query

  alias Core.Providers.{MerchantProvider, Provider}

  @type mode :: :live | :test
  @type method :: :pix_in | :pix_out

  @spec environment(mode()) :: :production | :sandbox
  def environment(:live), do: :production
  def environment(:test), do: :sandbox

  @doc "Provedores candidatos, em ordem de preferência."
  @spec candidates(Ecto.UUID.t(), method(), mode()) :: [Provider.t()]
  def candidates(merchant_id, method, mode) do
    environment = environment(mode)

    MerchantProvider
    |> Ash.Query.filter(
      merchant_id == ^merchant_id and method == ^method and active == true and
        provider.active == true and provider.environment == ^environment
    )
    |> Ash.Query.sort(priority: :asc, inserted_at: :asc)
    |> Ash.Query.load(:provider)
    |> Ash.read!(authorize?: false)
    |> Enum.map(& &1.provider)
  end

  @doc "Provedor preferido, ou `{:error, :no_provider}`."
  @spec route(Ecto.UUID.t(), method(), mode()) :: {:ok, Provider.t()} | {:error, :no_provider}
  def route(merchant_id, method, mode) do
    case candidates(merchant_id, method, mode) do
      [provider | _] -> {:ok, provider}
      [] -> {:error, :no_provider}
    end
  end
end
