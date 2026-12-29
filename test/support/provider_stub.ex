defmodule Core.ProviderStub do
  @moduledoc """
  Stub HTTP da BrasilCash para testes: responde o login automaticamente e
  passa as demais chamadas para `handler.(method, path, body)`, que devolve
  `{status, map}` ou só `map` (200). Cada chamada é enviada ao processo do
  teste como `{:provider_request, method, path, body}`.
  """

  def stub(handler) do
    test = self()

    Req.Test.stub(Core.Providers.BrasilCash, fn conn ->
      {:ok, raw, conn} = Plug.Conn.read_body(conn)
      body = if raw == "", do: nil, else: Jason.decode!(raw)

      case conn.request_path do
        "/gateway/auth" ->
          Req.Test.json(conn, %{"access_token" => "tok", "token_type" => "Bearer"})

        "/gateway" <> path ->
          send(test, {:provider_request, conn.method, path, body})

          case handler.(conn.method, path, body) do
            {status, response} -> conn |> Plug.Conn.put_status(status) |> Req.Test.json(response)
            response -> Req.Test.json(conn, response)
          end
      end
    end)
  end

  @doc "Resposta de QR dinâmico criado/consultado."
  def qrcode(txid, status \\ "ATIVA") do
    %{
      "txid" => txid,
      "status" => status,
      "pixCopiaECola" => "00020126580014br.gov.bcb.pix#{txid}6304ABCD",
      "calendario" => %{"criacao" => DateTime.to_iso8601(DateTime.utc_now()), "expiracao" => 3600}
    }
  end

  @doc "Resposta de intenção de pagamento."
  def intent(status, extra \\ %{}) do
    Map.merge(
      %{
        "id" => "intent-#{System.unique_integer([:positive])}",
        "type" => "PIX_KEY",
        "amount" => 1000,
        "feeAmount" => 50,
        "status" => status,
        "receiverInfo" => %{
          "holderName" => "Fulano de Tal",
          "cpfCnpj" => "12345678909",
          "endToEndId" => "E123"
        }
      },
      extra
    )
  end

  def business_error(message, code \\ "invalid_request"),
    do: {400, %{"message" => message, "parameterName" => code, "statusCode" => 400}}
end
