defmodule Core.Providers.BrasilCash do
  @moduledoc """
  Adapter da BrasilCash API V3 (https://developers.brasilcash.com.br).

    * Cash-in: QR Code dinâmico (`/v3/cashin/qrcode/dynamic/cob/{txId}`), com
      a chave Pix da conta (`credentials["pix_key"]`).
    * Cash-out: intenção de pagamento Pix por chave
      (`/v3/payment-intent/pix/key`) confirmada em modo assíncrono; o resultado
      final chega por webhook ou consulta.
    * Webhooks: `X-Signature` é o SHA-256 (hex) do secret do webhook,
      comparado em tempo constante.
  """
  @behaviour Core.Providers.Adapter

  alias Core.Providers.BrasilCash.Client
  alias Core.Providers.{Error, Event}

  @impl true
  def methods, do: [:pix_in, :pix_out]

  @impl true
  def fields do
    [
      %{key: "client_id", secret?: false, required?: true},
      %{key: "client_secret", secret?: true, required?: true},
      %{key: "username", secret?: false, required?: true},
      %{key: "password", secret?: true, required?: true},
      %{key: "webhook_secret", secret?: true, required?: true},
      %{key: "pix_key", secret?: false, required?: true}
    ]
  end

  # ---------------------------------------------------------------- cash-in

  @impl true
  def create_charge(config, params) do
    body =
      %{
        pagamento_apenas_devedor: false,
        valor: %{original: params.amount_cents, modalidadeAlteracao: false},
        chave: config.credentials["pix_key"],
        solicitacaoPagador: params[:description] || "",
        infoAdicionais: [],
        calendario: %{expiracao: params.expires_in_seconds}
      }
      |> put_payer(params[:payer])

    with {:ok, response} <-
           Client.request(config, :post, "/v3/cashin/qrcode/dynamic/cob/#{params.txid}",
             json: body
           ) do
      {:ok, charge_result(response, params.txid)}
    end
  end

  @impl true
  def get_charge(config, txid) do
    with {:ok, response} <- Client.request(config, :get, "/v3/cashin/qrcode/dynamic/cob/#{txid}") do
      {:ok, charge_result(response, txid)}
    end
  end

  defp put_payer(body, %{name: name, document: document} = payer) do
    Map.put(body, :devedor, %{nome: name, documento: document, email: payer[:email] || ""})
  end

  defp put_payer(body, _), do: body

  defp charge_result(response, txid) do
    calendar = response["calendario"] || %{}

    %{
      provider_ref: response["txid"] || txid,
      status: charge_status(response["status"]),
      pix_copy_paste: response["pixCopiaECola"],
      expires_at: expires_at(calendar["criacao"], calendar["expiracao"]),
      raw: response
    }
  end

  defp charge_status("CONCLUIDA"), do: :paid
  defp charge_status("REMOVIDA" <> _), do: :cancelled
  defp charge_status(_), do: :pending

  defp expires_at(created, seconds) when is_binary(created) and is_integer(seconds) do
    case DateTime.from_iso8601(created) do
      {:ok, datetime, _} -> DateTime.add(datetime, seconds)
      _ -> nil
    end
  end

  defp expires_at(_, _), do: nil

  # --------------------------------------------------------------- cash-out

  @impl true
  def create_payout(config, params) do
    body = %{
      amount: params.amount_cents,
      key_type: Atom.to_string(params.key_type),
      key: params.key,
      external_id: params.external_id,
      idempotency_key: params.idempotency_key,
      description: params[:description]
    }

    with {:ok, response} <-
           Client.request(config, :post, "/v3/payment-intent/pix/key", json: body) do
      {:ok, payout_result(response)}
    end
  end

  @impl true
  def confirm_payout(config, intent_id) do
    with {:ok, response} <-
           Client.request(config, :put, "/v3/payment-intent/#{intent_id}/confirm",
             json: %{async: true}
           ) do
      {:ok, payout_result(response)}
    end
  end

  @impl true
  def cancel_payout(config, intent_id) do
    with {:ok, _} <- Client.request(config, :delete, "/v3/payment-intent/#{intent_id}"), do: :ok
  end

  @impl true
  def get_payout(config, intent_id) do
    with {:ok, response} <- Client.request(config, :get, "/v3/payment-intent/#{intent_id}") do
      {:ok, payout_result(response)}
    end
  end

  defp payout_result(response) do
    receiver = response["receiverInfo"] || %{}

    %{
      provider_ref: response["id"],
      status: payout_status(response["status"]),
      fee_cents: response["feeAmount"],
      end_to_end_id: receiver["endToEndId"],
      receiver: %{
        name: receiver["holderName"],
        document: receiver["cpfCnpj"],
        bank_code: receiver["bankCode"],
        branch: receiver["branch"],
        account_number: receiver["accountNumber"]
      },
      error_code: response["errorCode"],
      error_message: response["errorMessage"],
      raw: response
    }
  end

  defp payout_status(status) when is_binary(status) do
    case String.downcase(status) do
      "pending" -> :pending
      "pending_approval" -> :pending
      "authorized" -> :authorized
      # a documentação traz o exemplo com o erro de digitação "provessing"
      s when s in ["processing", "provessing"] -> :processing
      "completed" -> :completed
      "failed" -> :failed
      "expired" -> :failed
      s when s in ["cancelled", "canceled", "rejected"] -> :cancelled
      _ -> :pending
    end
  end

  defp payout_status(_), do: :pending

  # ----------------------------------------------------------------- saldo

  @impl true
  def balance(config) do
    with {:ok, %{"available" => available, "blocked" => blocked}} <-
           Client.request(config, :get, "/v3/account/balance") do
      {:ok, %{available_cents: available, blocked_cents: blocked}}
    else
      {:ok, _} -> {:error, %Error{reason: :unknown, message: "unexpected balance response"}}
      error -> error
    end
  end

  # -------------------------------------------------------------- webhooks

  @impl true
  def verify_webhook(config, headers, _raw_body) do
    secret = config.credentials["webhook_secret"]
    signature = headers["x-signature"]

    if is_binary(secret) and secret != "" and is_binary(signature) and
         Plug.Crypto.secure_compare(sha256(secret), String.downcase(signature)) do
      :ok
    else
      {:error, :invalid_signature}
    end
  end

  defp sha256(value), do: :crypto.hash(:sha256, value) |> Base.encode16(case: :lower)

  @impl true
  def parse_webhook(_config, payload) when is_map(payload) do
    {:ok, [event(normalize_event_type(payload["eventType"]), payload["status"], payload)]}
  end

  def parse_webhook(_config, _payload), do: {:error, :invalid_payload}

  # PIX_OUT, pix.out e pix_out (webhook v2) significam a mesma coisa.
  defp normalize_event_type(type) when is_binary(type),
    do: type |> String.downcase() |> String.replace("_", ".")

  defp normalize_event_type(_), do: nil

  defp event("pix.in", "paid", %{"type" => "Qrcode"} = payload) do
    build(:charge_paid, payload,
      reference: %{txid: payload["external_id"], end_to_end_id: payload["endToEndId"]},
      payer: payer(payload["payer"])
    )
  end

  defp event("pix.out", "paid", payload) do
    build(:payout_completed, payload, reference: payout_reference(payload))
  end

  defp event("pix.out", status, payload) when status in ["failed", "expired"] do
    build(:payout_failed, payload,
      reference: payout_reference(payload),
      error_code: payload["error_code"],
      error_message: payload["error_reason"]
    )
  end

  # Devolução que a nossa conta fez de um Pix recebido (cobrança).
  defp event("pix.out", "refunded", payload) do
    build(:charge_refunded, payload, reference: %{end_to_end_id: payload["endToEndId"]})
  end

  # Pix que enviamos e o recebedor devolveu.
  defp event("pix.in", "refunded", payload) do
    build(:payout_refunded, payload, reference: payout_reference(payload))
  end

  defp event(_type, _status, payload), do: build(:ignored, payload, [])

  defp payout_reference(payload) do
    %{
      external_id: payload["external_id"],
      provider_ref: payload["payment_intent_id"],
      end_to_end_id: payload["endToEndId"]
    }
    |> Map.reject(fn {_k, v} -> is_nil(v) or v == "" end)
  end

  defp build(type, payload, opts) do
    id = payload["pixId"] || payload["tefId"] || payload["tedId"] || payload["endToEndId"]

    %Event{
      type: type,
      dedup_key: "#{id}:#{payload["status"]}",
      reference: Keyword.get(opts, :reference, %{}),
      amount_cents: payload["amount"],
      payer: Keyword.get(opts, :payer),
      error_code: Keyword.get(opts, :error_code),
      error_message: Keyword.get(opts, :error_message),
      occurred_at: occurred_at(payload["transaction_date"]),
      raw: payload
    }
  end

  defp payer(%{} = payer) do
    %{name: payer["name"], document: payer["document"], ispb: payer["ispb"]}
  end

  defp payer(_), do: nil

  # transaction_date vem sem fuso (horário de Brasília) ou com offset.
  defp occurred_at(value) when is_binary(value) do
    value = Regex.replace(~r/(\.\d{6})\d+/, value, "\\1")

    case DateTime.from_iso8601(value) do
      {:ok, datetime, _} ->
        datetime

      {:error, :missing_offset} ->
        case NaiveDateTime.from_iso8601(value) do
          {:ok, naive} -> naive |> DateTime.from_naive!("Etc/UTC") |> DateTime.add(3 * 3600)
          _ -> nil
        end

      _ ->
        nil
    end
  end

  defp occurred_at(_), do: nil
end
