defmodule Core.Providers.BrasilCashTest do
  use ExUnit.Case, async: true

  alias Core.Providers.{BrasilCash, Error, Event}

  @credentials %{
    "client_id" => "cid",
    "client_secret" => "csecret",
    "username" => "api-user",
    "password" => "api-pass",
    "webhook_secret" => "whsec_abc",
    "pix_key" => "11222333000181"
  }

  setup do
    config = %{
      provider_id: Ecto.UUID.generate(),
      environment: :sandbox,
      credentials: @credentials
    }

    %{config: config}
  end

  # Responde as rotas com `handler.(method, path, body, conn)` e avisa o teste
  # de cada requisição recebida.
  defp stub(handler) do
    test = self()

    Req.Test.stub(BrasilCash, fn conn ->
      {:ok, raw, conn} = Plug.Conn.read_body(conn)
      body = if raw == "", do: nil, else: Jason.decode!(raw)
      send(test, {:request, conn.method, conn.request_path, Map.new(conn.req_headers), body})

      case {conn.method, conn.request_path} do
        {"POST", "/gateway/auth"} ->
          Req.Test.json(conn, %{
            "access_token" => "tok-1",
            "token_type" => "Bearer",
            "expires_in" => DateTime.utc_now() |> DateTime.add(86_400) |> DateTime.to_iso8601()
          })

        {method, "/gateway" <> path} ->
          handler.(method, path, body, conn)
      end
    end)
  end

  defp respond(conn, status, body),
    do: conn |> Plug.Conn.put_status(status) |> Req.Test.json(body)

  describe "autenticação" do
    test "faz login com Basic e usuário/senha e reaproveita o token", %{config: config} do
      stub(fn "GET", "/v3/account/balance", _, conn ->
        Req.Test.json(conn, %{"available" => 1, "blocked" => 0})
      end)

      assert {:ok, _} = BrasilCash.balance(config)
      assert {:ok, _} = BrasilCash.balance(config)

      assert_received {:request, "POST", "/gateway/auth", headers, body}
      assert headers["authorization"] == "Basic " <> Base.encode64("cid:csecret")
      assert body == %{"username" => "api-user", "password" => "api-pass"}

      assert_received {:request, "GET", _, %{"authorization" => "Bearer tok-1"}, _}
      assert_received {:request, "GET", _, _, _}
      refute_received {:request, "POST", "/gateway/auth", _, _}
    end

    test "token recusado (401) é renovado e a chamada repetida uma vez", %{config: config} do
      calls = :counters.new(1, [])

      stub(fn "GET", "/v3/account/balance", _, conn ->
        :counters.add(calls, 1, 1)

        if :counters.get(calls, 1) == 1,
          do:
            respond(conn, 401, %{
              "message" => "Missing or invalid Bearer token",
              "parameterName" => "unauthorized",
              "statusCode" => 401
            }),
          else: Req.Test.json(conn, %{"available" => 10, "blocked" => 2})
      end)

      assert {:ok, %{available_cents: 10, blocked_cents: 2}} = BrasilCash.balance(config)
      assert :counters.get(calls, 1) == 2
      assert_received {:request, "POST", "/gateway/auth", _, _}
      assert_received {:request, "POST", "/gateway/auth", _, _}
    end

    test "credenciais inválidas viram erro :unauthorized", %{config: config} do
      Req.Test.stub(BrasilCash, fn conn ->
        respond(conn, 401, %{
          "message" => "Invalid Username or Password",
          "parameterName" => "unauthorized",
          "statusCode" => 401
        })
      end)

      assert {:error,
              %Error{
                reason: :unauthorized,
                message: "Invalid Username or Password",
                retryable?: false
              }} =
               BrasilCash.balance(config)
    end
  end

  describe "cobrança (cash-in)" do
    test "cria QR dinâmico com a chave da conta e o devedor", %{config: config} do
      stub(fn "POST", "/v3/cashin/qrcode/dynamic/cob/TXID000000000000000000000000001", _, conn ->
        Req.Test.json(conn, %{
          "txid" => "TXID000000000000000000000000001",
          "status" => "ATIVA",
          "pixCopiaECola" => "000201...6304ABCD",
          "calendario" => %{"criacao" => "2026-10-22T10:00:00Z", "expiracao" => 3600}
        })
      end)

      assert {:ok, charge} =
               BrasilCash.create_charge(config, %{
                 txid: "TXID000000000000000000000000001",
                 amount_cents: 1500,
                 expires_in_seconds: 3600,
                 description: "Pedido 1",
                 payer: %{name: "Fulano", document: "12345678909", email: "f@x.com"}
               })

      assert charge.status == :pending
      assert charge.pix_copy_paste == "000201...6304ABCD"
      assert charge.expires_at == ~U[2026-10-22 11:00:00Z]

      assert_received {:request, "POST", "/gateway/v3/cashin/" <> _, _, body}
      assert body["valor"] == %{"original" => 1500, "modalidadeAlteracao" => false}
      assert body["chave"] == "11222333000181"
      assert body["calendario"] == %{"expiracao" => 3600}

      assert body["devedor"] == %{
               "nome" => "Fulano",
               "documento" => "12345678909",
               "email" => "f@x.com"
             }
    end

    test "consulta mapeia CONCLUIDA para :paid e REMOVIDA para :cancelled", %{config: config} do
      stub(fn "GET", "/v3/cashin/qrcode/dynamic/cob/" <> txid, _, conn ->
        status = if txid == "PAGO", do: "CONCLUIDA", else: "REMOVIDA_PELO_PSP"
        Req.Test.json(conn, %{"txid" => txid, "status" => status})
      end)

      assert {:ok, %{status: :paid}} = BrasilCash.get_charge(config, "PAGO")
      assert {:ok, %{status: :cancelled}} = BrasilCash.get_charge(config, "OUTRO")
    end
  end

  describe "pagamento (cash-out)" do
    @intent %{
      "id" => "3f2b8c1e-5a47-4d9b-9c1a-7e6d2f0a1b34",
      "type" => "PIX_KEY",
      "amount" => 10_000,
      "feeAmount" => 50,
      "status" => "PENDING",
      "receiverInfo" => %{
        "holderName" => "Fulano",
        "cpfCnpj" => "12345678909",
        "endToEndId" => "E000"
      }
    }

    test "cria a intenção com chave, idempotência e referência externa", %{config: config} do
      stub(fn "POST", "/v3/payment-intent/pix/key", _, conn -> Req.Test.json(conn, @intent) end)

      assert {:ok, payout} =
               BrasilCash.create_payout(config, %{
                 amount_cents: 10_000,
                 key_type: :cpf,
                 key: "12345678909",
                 external_id: "payout-1",
                 idempotency_key: "payout-1",
                 description: "Saque"
               })

      assert payout.provider_ref == @intent["id"]
      assert payout.status == :pending
      assert payout.fee_cents == 50
      assert payout.receiver.name == "Fulano"

      assert_received {:request, "POST", "/gateway/v3/payment-intent/pix/key", _, body}

      assert body == %{
               "amount" => 10_000,
               "key_type" => "cpf",
               "key" => "12345678909",
               "external_id" => "payout-1",
               "idempotency_key" => "payout-1",
               "description" => "Saque"
             }
    end

    test "confirma em modo assíncrono", %{config: config} do
      stub(fn "PUT", "/v3/payment-intent/" <> _, _, conn ->
        Req.Test.json(conn, %{@intent | "status" => "provessing"})
      end)

      assert {:ok, %{status: :processing}} = BrasilCash.confirm_payout(config, @intent["id"])
      assert_received {:request, "PUT", path, _, %{"async" => true}}
      assert path == "/gateway/v3/payment-intent/#{@intent["id"]}/confirm"
    end

    test "consulta e cancelamento", %{config: config} do
      stub(fn
        "GET", "/v3/payment-intent/" <> _, _, conn ->
          Req.Test.json(
            conn,
            Map.merge(@intent, %{
              "status" => "failed",
              "errorCode" => "AC03",
              "errorMessage" => "Conta inválida"
            })
          )

        "DELETE", "/v3/payment-intent/" <> _, _, conn ->
          Req.Test.json(conn, %{})
      end)

      assert {:ok, %{status: :failed, error_code: "AC03", error_message: "Conta inválida"}} =
               BrasilCash.get_payout(config, @intent["id"])

      assert :ok = BrasilCash.cancel_payout(config, @intent["id"])
    end
  end

  describe "erros" do
    test "recusa de negócio mantém mensagem e campo", %{config: config} do
      stub(fn _, _, _, conn ->
        respond(conn, 400, %{
          "message" => "Saldo para pagamento insuficiente. Valor necessário: 10050",
          "parameterName" => "amount",
          "statusCode" => 400
        })
      end)

      assert {:error,
              %Error{reason: :invalid_request, code: "amount", status: 400, retryable?: false} =
                error} =
               BrasilCash.balance(config)

      assert error.message =~ "Saldo"
    end

    test "429 e 5xx podem ser repetidos", %{config: config} do
      stub(fn "GET", "/v3/account/balance", _, conn ->
        conn
        |> Plug.Conn.put_resp_header("retry-after", "60")
        |> respond(429, %{"message" => "Too many"})
      end)

      assert {:error, %Error{reason: :rate_limited, retryable?: true, retry_after: 60}} =
               BrasilCash.balance(config)

      stub(fn _, _, _, conn -> respond(conn, 502, %{"message" => "Upstream provider failed"}) end)
      assert {:error, %Error{reason: :unavailable, retryable?: true}} = BrasilCash.balance(config)
    end

    test "falha de rede é :unavailable e repetível", %{config: config} do
      Req.Test.stub(BrasilCash, &Req.Test.transport_error(&1, :econnrefused))
      assert {:error, %Error{reason: :unavailable, retryable?: true}} = BrasilCash.balance(config)
    end
  end

  describe "webhooks" do
    test "assinatura é o sha256 do secret", %{config: config} do
      valid = :crypto.hash(:sha256, "whsec_abc") |> Base.encode16(case: :lower)

      assert :ok = BrasilCash.verify_webhook(config, %{"x-signature" => valid}, "{}")

      assert :ok =
               BrasilCash.verify_webhook(config, %{"x-signature" => String.upcase(valid)}, "{}")

      assert {:error, :invalid_signature} =
               BrasilCash.verify_webhook(config, %{"x-signature" => "00"}, "{}")

      assert {:error, :invalid_signature} = BrasilCash.verify_webhook(config, %{}, "{}")

      no_secret = put_in(config.credentials["webhook_secret"], "")

      assert {:error, :invalid_signature} =
               BrasilCash.verify_webhook(no_secret, %{"x-signature" => valid}, "{}")
    end

    test "Pix recebido por QR vira :charge_paid com txid e pagador", %{config: config} do
      payload = %{
        "pixId" => 223_344,
        "endToEndId" => "E000",
        "status" => "paid",
        "amount" => 5000,
        "payer" => %{"name" => "João", "document" => "98765432100", "ispb" => "00000000"},
        "external_id" => "TXID123",
        "type" => "Qrcode",
        "method" => "cashin",
        "eventType" => "PIX_IN",
        "transaction_date" => "2026-10-26T15:00:00"
      }

      assert {:ok, [%Event{} = event]} = BrasilCash.parse_webhook(config, payload)
      assert event.type == :charge_paid
      assert event.reference == %{txid: "TXID123", end_to_end_id: "E000"}
      assert event.amount_cents == 5000
      assert event.payer.name == "João"
      assert event.dedup_key == "223344:paid"
      assert event.occurred_at == ~U[2026-10-26 18:00:00Z]
    end

    test "Pix enviado: sucesso, falha (v1 e v2) e devolução", %{config: config} do
      paid = %{
        "pixId" => 1,
        "status" => "paid",
        "amount" => 100,
        "external_id" => "payout-1",
        "endToEndId" => "E1",
        "eventType" => "PIX_OUT"
      }

      assert {:ok,
              [
                %{
                  type: :payout_completed,
                  reference: %{external_id: "payout-1", end_to_end_id: "E1"}
                }
              ]} =
               BrasilCash.parse_webhook(config, paid)

      failed_v2 = %{
        "pixId" => 2,
        "status" => "failed",
        "external_id" => "payout-2",
        "payment_intent_id" => "intent-2",
        "error_code" => "AM04",
        "error_reason" => "Saldo insuficiente",
        "eventType" => "pix_out"
      }

      assert {:ok,
              [
                %{type: :payout_failed, error_code: "AM04", error_message: "Saldo insuficiente"} =
                  event
              ]} =
               BrasilCash.parse_webhook(config, failed_v2)

      assert event.reference == %{external_id: "payout-2", provider_ref: "intent-2"}

      returned = %{
        "pixId" => "3233",
        "status" => "refunded",
        "external_id" => "payout-3",
        "eventType" => "pix.in"
      }

      assert {:ok, [%{type: :payout_refunded, reference: %{external_id: "payout-3"}}]} =
               BrasilCash.parse_webhook(config, returned)

      refund_sent = %{
        "pixId" => "2023",
        "status" => "refunded",
        "endToEndId" => "E9",
        "eventType" => "pix.out"
      }

      assert {:ok, [%{type: :charge_refunded, reference: %{end_to_end_id: "E9"}}]} =
               BrasilCash.parse_webhook(config, refund_sent)
    end

    test "confirmação recusada mas ainda autorizada, TED e Pix fora de cobrança são ignorados", %{
      config: config
    } do
      for payload <- [
            %{
              "pixId" => 9,
              "status" => "authorized",
              "error_code" => "ERR_INVALID_AMOUNT",
              "eventType" => "pix_out"
            },
            %{"tedId" => 1, "status" => "paid", "eventType" => "TED_IN"},
            %{"pixId" => 5, "status" => "paid", "type" => "Dict", "eventType" => "PIX_IN"}
          ] do
        assert {:ok, [%{type: :ignored}]} = BrasilCash.parse_webhook(config, payload)
      end

      assert {:error, :invalid_payload} = BrasilCash.parse_webhook(config, "x")
    end
  end
end
