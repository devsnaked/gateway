defmodule Core.Payments.Public do
  @moduledoc """
  Representação pública de cobranças e pagamentos: a mesma na API v1 e nos
  webhooks. Nunca expõe dados internos (provedor, referências do provedor).
  """
  alias Core.Payments.{Charge, Payout}

  @spec data(Charge.t() | Payout.t()) :: map()
  def data(%Charge{} = charge) do
    %{
      id: charge.id,
      object: "charge",
      mode: charge.mode,
      status: charge.status,
      amount_cents: charge.amount_cents,
      paid_amount_cents: charge.paid_amount_cents,
      description: charge.description,
      external_id: charge.external_id,
      txid: charge.txid,
      pix_copy_paste: charge.pix_copy_paste,
      end_to_end_id: charge.end_to_end_id,
      payer: charge.payer,
      payer_info: charge.payer_info,
      failure_reason: charge.failure_reason,
      expires_at: charge.expires_at,
      paid_at: charge.paid_at,
      refunded_at: charge.refunded_at,
      created_at: charge.inserted_at
    }
  end

  def data(%Payout{} = payout) do
    %{
      id: payout.id,
      object: "payout",
      mode: payout.mode,
      status: payout.status,
      amount_cents: payout.amount_cents,
      fee_cents: payout.fee_cents,
      key_type: payout.key_type,
      key: payout.key,
      description: payout.description,
      external_id: payout.external_id,
      end_to_end_id: payout.end_to_end_id,
      receiver: payout.receiver,
      failure_code: payout.failure_code,
      failure_reason: payout.failure_reason,
      completed_at: payout.completed_at,
      created_at: payout.inserted_at
    }
  end
end
