defmodule Core.Webhooks.Changes.PublishStatusChange do
  @moduledoc """
  Depois de uma transição de cobrança ou pagamento, publica o evento do
  gateway correspondente ao novo status (na mesma transação, então só sai se
  a transição for gravada). Com `event:` publica esse evento sempre.
  """
  use Ash.Resource.Change

  alias Core.Payments.{Charge, Payout}

  @impl true
  def change(changeset, opts, _context) do
    Ash.Changeset.after_action(changeset, fn changeset, record ->
      event = opts[:event] || event_for(record, changeset.data.status)

      if event,
        do: Core.Webhooks.publish(record.merchant_id, event, Core.Webhooks.Payloads.data(record))

      {:ok, record}
    end)
  end

  # Só registra um after_action; o status anterior vem do registro carregado.
  @impl true
  def atomic(changeset, opts, context), do: {:ok, change(changeset, opts, context)}

  defp event_for(%{status: same}, same), do: nil

  defp event_for(%Charge{status: status}, _old)
       when status in [:paid, :expired, :failed, :refunded], do: "charge.#{status}"

  defp event_for(%Payout{status: status}, _old)
       when status in [:processing, :completed, :failed, :returned],
       do: "payout.#{status}"

  defp event_for(_record, _old), do: nil
end
