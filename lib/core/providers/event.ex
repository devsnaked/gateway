defmodule Core.Providers.Event do
  @moduledoc """
  Evento de webhook de provedor já normalizado.

  Tipos:

    * `:charge_paid` — Pix recebido numa cobrança (`reference.txid`);
    * `:charge_refunded` — devolução de um Pix recebido (`reference.end_to_end_id`);
    * `:payout_completed` / `:payout_failed` — resultado de um pagamento
      (`reference.external_id` = id do pagamento no gateway, `reference.provider_ref`
      = id da intenção no provedor, quando houver);
    * `:payout_refunded` — Pix enviado foi devolvido pelo recebedor;
    * `:ignored` — evento que o gateway não trata (TED, TEF, Pix fora de cobrança...).

  `dedup_key` identifica a notificação no provedor (o mesmo evento pode chegar
  mais de uma vez).
  """
  @enforce_keys [:type, :dedup_key, :raw]
  defstruct [
    :type,
    :dedup_key,
    :amount_cents,
    :payer,
    :error_code,
    :error_message,
    :occurred_at,
    :raw,
    reference: %{}
  ]

  @type type ::
          :charge_paid
          | :charge_refunded
          | :payout_completed
          | :payout_failed
          | :payout_refunded
          | :ignored

  @type t :: %__MODULE__{
          type: type(),
          dedup_key: String.t(),
          reference: %{
            optional(:txid) => String.t(),
            optional(:external_id) => String.t(),
            optional(:provider_ref) => String.t(),
            optional(:end_to_end_id) => String.t()
          },
          amount_cents: integer() | nil,
          payer: map() | nil,
          error_code: String.t() | nil,
          error_message: String.t() | nil,
          occurred_at: DateTime.t() | nil,
          raw: map()
        }
end
