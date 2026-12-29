defmodule Core.Providers.Error do
  @moduledoc """
  Erro normalizado de provedor.

    * `reason`: categoria estável para regras (`:invalid_request`,
      `:unauthorized`, `:forbidden`, `:not_found`, `:conflict`,
      `:rate_limited`, `:unavailable`, `:unknown`);
    * `message`/`code`: o que o provedor disse (para exibir e auditar);
    * `retryable?`: se a mesma chamada pode dar certo mais tarde.
  """
  defexception [:reason, :message, :code, :status, :retry_after, retryable?: false]

  @type t :: %__MODULE__{
          reason: atom(),
          message: String.t() | nil,
          code: String.t() | nil,
          status: integer() | nil,
          retry_after: non_neg_integer() | nil,
          retryable?: boolean()
        }

  @impl true
  def message(%__MODULE__{reason: reason, message: message}), do: "#{reason}: #{message}"

  @doc "Categoria a partir do status HTTP."
  @spec reason_for_status(integer()) :: atom()
  def reason_for_status(400), do: :invalid_request
  def reason_for_status(401), do: :unauthorized
  def reason_for_status(403), do: :forbidden
  def reason_for_status(404), do: :not_found
  def reason_for_status(409), do: :conflict
  def reason_for_status(422), do: :invalid_request
  def reason_for_status(429), do: :rate_limited
  def reason_for_status(status) when status >= 500, do: :unavailable
  def reason_for_status(_), do: :unknown

  @doc "Vale tentar de novo?"
  @spec retryable_status?(integer()) :: boolean()
  def retryable_status?(status), do: status == 429 or status >= 500
end
