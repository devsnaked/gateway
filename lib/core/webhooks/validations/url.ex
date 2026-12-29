defmodule Core.Webhooks.Validations.Url do
  @moduledoc """
  URL absoluta com host. Exige `https`, exceto quando
  `config :gateway, :allow_http_webhooks, true` (dev/test).
  A checagem de destino interno (SSRF) acontece na entrega, após resolver o DNS.
  """
  use Ash.Resource.Validation

  @impl true
  def validate(changeset, _opts, _context) do
    url = Ash.Changeset.get_attribute(changeset, :url)

    case URI.new(url || "") do
      {:ok, %URI{scheme: "https", host: host}} when is_binary(host) and host != "" ->
        :ok

      {:ok, %URI{scheme: "http", host: host}} when is_binary(host) and host != "" ->
        if Application.get_env(:gateway, :allow_http_webhooks, false),
          do: :ok,
          else: {:error, field: :url, message: "must use https"}

      _ ->
        {:error, field: :url, message: "must be a valid URL"}
    end
  end
end
