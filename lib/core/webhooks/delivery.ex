defmodule Core.Webhooks.Delivery do
  @moduledoc """
  Envio HTTP de webhooks aos clientes.

  ## Assinatura

  Header `x-gateway-signature: t=<unix>,v1=<hex>`, onde `v1` é o
  HMAC-SHA256 de `"<t>.<corpo>"` com o secret do endpoint. O cliente deve
  recalcular, comparar em tempo constante e recusar timestamps antigos
  (ex.: mais de 5 minutos) para evitar replay.

  ## Destinos

  Antes de enviar, o host é resolvido e endereços internos (loopback, redes
  privadas, link-local, CGNAT, multicast) são recusados, a menos que
  `config :gateway, :allow_private_webhook_targets, true` (dev/test).
  Redirecionamentos não são seguidos.
  """

  import Bitwise

  @backoff_seconds [30, 120, 600, 3600, 21_600, 86_400]
  @max_attempts length(@backoff_seconds) + 1

  @doc "Total de tentativas antes de desistir."
  def max_attempts, do: @max_attempts

  @doc "Espera antes da próxima tentativa, dado o número de tentativas já feitas."
  @spec backoff(pos_integer()) :: pos_integer() | nil
  def backoff(attempts), do: Enum.at(@backoff_seconds, attempts - 1)

  @spec signature(String.t(), integer(), String.t()) :: String.t()
  def signature(secret, timestamp, body) do
    :crypto.mac(:hmac, :sha256, secret, "#{timestamp}.#{body}") |> Base.encode16(case: :lower)
  end

  @doc """
  Envia o corpo ao endpoint. `{:ok, status}` para 2xx; `{:error, status | nil, motivo}`
  caso contrário.
  """
  @spec send(String.t(), String.t(), String.t(), map()) ::
          {:ok, integer()} | {:error, integer() | nil, String.t()}
  def send(url, secret, body, headers) do
    timestamp = System.system_time(:second)

    with :ok <- check_destination(url) do
      request =
        [
          url: url,
          method: :post,
          body: body,
          headers:
            Map.merge(headers, %{
              "content-type" => "application/json",
              "user-agent" => "Gateway-Webhooks/1.0",
              "x-gateway-signature" => "t=#{timestamp},v1=#{signature(secret, timestamp, body)}"
            }),
          retry: false,
          redirect: false,
          receive_timeout: 10_000,
          connect_options: [timeout: 5_000]
        ]
        |> Keyword.merge(Application.get_env(:gateway, __MODULE__, [])[:req_options] || [])

      case Req.request(request) do
        {:ok, %Req.Response{status: status}} when status in 200..299 -> {:ok, status}
        {:ok, %Req.Response{status: status}} -> {:error, status, "HTTP #{status}"}
        {:error, exception} -> {:error, nil, Exception.message(exception)}
      end
    else
      {:error, reason} -> {:error, nil, reason}
    end
  end

  @doc "Recusa destinos internos (proteção contra SSRF)."
  @spec check_destination(String.t()) :: :ok | {:error, String.t()}
  def check_destination(url) do
    if Application.get_env(:gateway, :allow_private_webhook_targets, false) do
      :ok
    else
      with %URI{host: host} when is_binary(host) <- URI.parse(url),
           {:ok, addresses} <- resolve(host) do
        if Enum.any?(addresses, &internal?/1),
          do: {:error, "destination resolves to an internal address"},
          else: :ok
      else
        _ -> {:error, "destination host could not be resolved"}
      end
    end
  end

  defp resolve(host) do
    host = String.trim(host, "[") |> String.trim("]") |> String.to_charlist()

    case :inet.parse_address(host) do
      {:ok, address} ->
        {:ok, [address]}

      {:error, _} ->
        v4 =
          case :inet.getaddrs(host, :inet),
            do: (
              {:ok, a} -> a
              _ -> []
            )

        v6 =
          case :inet.getaddrs(host, :inet6),
            do: (
              {:ok, a} -> a
              _ -> []
            )

        if v4 ++ v6 == [], do: {:error, :nxdomain}, else: {:ok, v4 ++ v6}
    end
  end

  @doc false
  def internal?({a, b, _, _}) do
    a in [0, 10, 127] or
      (a == 100 and (b &&& 0xC0) == 64) or
      (a == 169 and b == 254) or
      (a == 172 and b in 16..31) or
      (a == 192 and b == 168) or
      a >= 224
  end

  def internal?({0, 0, 0, 0, 0, 0, 0, 1}), do: true
  def internal?({0, 0, 0, 0, 0, 0, 0, 0}), do: true

  def internal?({0, 0, 0, 0, 0, 0xFFFF, hi, lo}),
    do: internal?({hi >>> 8, hi &&& 0xFF, lo >>> 8, lo &&& 0xFF})

  def internal?({first, _, _, _, _, _, _, _}) when (first &&& 0xFE00) == 0xFC00, do: true
  def internal?({first, _, _, _, _, _, _, _}) when (first &&& 0xFFC0) == 0xFE80, do: true
  def internal?({first, _, _, _, _, _, _, _}) when (first &&& 0xFF00) == 0xFF00, do: true
  def internal?(_), do: false
end
