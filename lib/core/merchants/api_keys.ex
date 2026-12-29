defmodule Core.Merchants.ApiKeys do
  @moduledoc """
  Geração e verificação de segredos de chave de API.

  O segredo tem 32 caracteres aleatórios (192 bits) depois de `gw_<modo>_`;
  só o SHA-256 é persistido, então a busca é por igualdade de hash (sem
  comparação de texto puro).
  """
  alias Core.Merchants.ApiKey

  @touch_interval_seconds 60

  @spec generate_secret(:live | :test) :: String.t()
  def generate_secret(mode) when mode in [:live, :test] do
    "gw_#{mode}_" <> Base.url_encode64(:crypto.strong_rand_bytes(24), padding: false)
  end

  @spec hash(String.t()) :: String.t()
  def hash(secret), do: :crypto.hash(:sha256, secret) |> Base.encode16(case: :lower)

  @doc """
  Autentica um segredo: chave existente, não revogada e de cliente ativo.
  Devolve a chave com o cliente carregado (pronta para ser ator) e registra
  o último uso no máximo uma vez por minuto.
  """
  @spec authenticate(String.t() | nil) :: {:ok, ApiKey.t()} | {:error, :invalid_api_key}
  def authenticate("gw_" <> _ = secret) do
    ApiKey
    |> Ash.Query.for_read(:by_secret_hash, %{secret_hash: hash(secret)})
    |> Ash.read_one(authorize?: false)
    |> case do
      {:ok, %ApiKey{merchant: %{status: :active}} = key} -> {:ok, maybe_touch(key)}
      _ -> {:error, :invalid_api_key}
    end
  end

  def authenticate(_), do: {:error, :invalid_api_key}

  defp maybe_touch(%ApiKey{last_used_at: last} = key) do
    if is_nil(last) or DateTime.diff(DateTime.utc_now(), last) >= @touch_interval_seconds do
      key
      |> Ash.Changeset.for_update(:touch, %{}, authorize?: false)
      |> Ash.update!()
      |> Map.put(:merchant, key.merchant)
    else
      key
    end
  end
end
