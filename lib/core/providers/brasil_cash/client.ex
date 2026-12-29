defmodule Core.Providers.BrasilCash.Client do
  @moduledoc """
  Cliente HTTP da BrasilCash API V3.

    * Autenticação: `POST /auth` com Basic `client_id:client_secret` e
      `username`/`password` no corpo; o token (24h) fica no `TokenCache`.
    * Toda chamada autenticada que volta 401 descarta o token e tenta uma vez
      com um token novo.
    * Erros `{message, parameterName, statusCode}` viram `Core.Providers.Error`.

  Opções extras do Req vêm de `config :gateway, Core.Providers.BrasilCash, req_options: [...]`
  (nos testes, `plug: {Req.Test, Core.Providers.BrasilCash}`).
  """
  alias Core.Providers.BrasilCash.TokenCache
  alias Core.Providers.Error

  @base_urls %{
    sandbox: "https://hml-api.brasilcash.com.br/gateway",
    production: "https://api.brasilcash.com.br/gateway"
  }

  @token_ttl_fallback_seconds 23 * 3600

  @doc "URL base do ambiente."
  def base_url(environment), do: Map.fetch!(@base_urls, environment)

  @doc "Chamada autenticada. `opts` são opções do Req (`json:`, `params:`)."
  @spec request(map(), atom(), String.t(), keyword()) :: {:ok, term()} | {:error, Error.t()}
  def request(config, method, path, opts \\ []) do
    with {:ok, token} <- token(config) do
      case send_request(config, method, path, token, opts) do
        {:error, %Error{reason: :unauthorized}} ->
          TokenCache.delete(TokenCache.key(config))

          with {:ok, token} <- token(config),
               do: send_request(config, method, path, token, opts)

        result ->
          result
      end
    end
  end

  @doc "Token Bearer válido (do cache ou de um login novo)."
  @spec token(map()) :: {:ok, String.t()} | {:error, Error.t()}
  def token(config) do
    key = TokenCache.key(config)

    case TokenCache.get(key) do
      {:ok, token} ->
        {:ok, token}

      :miss ->
        with {:ok, token, expires_at} <- authenticate(config) do
          TokenCache.put(key, token, expires_at)
          {:ok, token}
        end
    end
  end

  defp authenticate(%{credentials: credentials} = config) do
    basic = Base.encode64("#{credentials["client_id"]}:#{credentials["client_secret"]}")

    config
    |> new_request(
      method: :post,
      url: "/auth",
      headers: [{"authorization", "Basic " <> basic}],
      json: %{username: credentials["username"], password: credentials["password"]}
    )
    |> run()
    |> case do
      {:ok, %{"access_token" => token} = body} ->
        {:ok, token, expires_at(body["expires_in"])}

      {:ok, _} ->
        {:error, %Error{reason: :unknown, message: "auth response without access_token"}}

      {:error, _} = error ->
        error
    end
  end

  # A validade vem como data com fuso e 7 casas de fração; se não der para ler,
  # assume quase 24h (o 401 renova de qualquer forma).
  defp expires_at(value) when is_binary(value) do
    trimmed = Regex.replace(~r/(\.\d{6})\d+/, value, "\\1")

    case DateTime.from_iso8601(trimmed) do
      {:ok, datetime, _offset} -> datetime
      _ -> fallback_expiry()
    end
  end

  defp expires_at(_), do: fallback_expiry()

  defp fallback_expiry, do: DateTime.add(DateTime.utc_now(), @token_ttl_fallback_seconds)

  defp send_request(config, method, path, token, opts) do
    config
    |> new_request([method: method, url: path, auth: {:bearer, token}] ++ opts)
    |> run()
  end

  defp new_request(config, opts) do
    extra = Application.get_env(:gateway, Core.Providers.BrasilCash, [])[:req_options] || []

    [base_url: base_url(config.environment), retry: false, receive_timeout: 30_000]
    |> Keyword.merge(extra)
    |> Keyword.merge(opts)
    |> Req.new()
  end

  defp run(request) do
    case Req.request(request) do
      {:ok, %Req.Response{status: status, body: body}} when status in 200..299 ->
        {:ok, body}

      {:ok, %Req.Response{status: status, body: body} = response} ->
        {:error, error_from_response(status, body, response)}

      {:error, exception} ->
        {:error,
         %Error{reason: :unavailable, message: Exception.message(exception), retryable?: true}}
    end
  end

  defp error_from_response(status, body, response) do
    body = if is_map(body), do: body, else: %{}

    %Error{
      reason: Error.reason_for_status(status),
      status: status,
      message: body["message"] || "HTTP #{status}",
      code: body["parameterName"],
      retryable?: Error.retryable_status?(status),
      retry_after: retry_after(response)
    }
  end

  defp retry_after(response) do
    with [value | _] <- Req.Response.get_header(response, "retry-after"),
         {seconds, ""} <- Integer.parse(value) do
      seconds
    else
      _ -> nil
    end
  end
end
