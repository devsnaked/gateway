defmodule Core.Webhooks.Inbound do
  @moduledoc """
  Webhooks de provedores: gravação (com dedup) e aplicação dos eventos às
  cobranças e pagamentos.

  Segurança: um evento só altera operações do próprio provedor que o enviou.
  Eventos repetidos ou fora de ordem são idempotentes (operação já no estado
  final é mantida).
  """
  require Ash.Query

  alias Core.Payments.{Charge, Payout}
  alias Core.Providers.Event
  alias Core.Webhooks.InboundEvent

  @doc "Grava o evento e agenda o processamento (repetições são descartadas)."
  @spec receive(Core.Providers.Provider.t(), Event.t()) :: InboundEvent.t()
  def receive(provider, %Event{} = event) do
    record =
      InboundEvent
      |> Ash.Changeset.for_create(
        :receive,
        %{
          provider_id: provider.id,
          event_type: event.type,
          dedup_key: event.dedup_key,
          reference: event.reference,
          amount_cents: event.amount_cents,
          payer: event.payer,
          error_code: event.error_code,
          error_message: event.error_message,
          occurred_at: event.occurred_at,
          payload: event.raw
        },
        authorize?: false
      )
      |> Ash.create!()

    if record.status == :pending, do: AshOban.run_trigger(record, :process)
    record
  end

  @doc """
  Aplica o evento. Devolve `{:processed, resultado}` ou `{:ignored, motivo}`;
  erros inesperados sobem para o AshOban repetir.
  """
  @spec apply(InboundEvent.t()) :: {:processed | :ignored, String.t()}
  def apply(%InboundEvent{event_type: :ignored}),
    do: {:ignored, "event not handled by the gateway"}

  def apply(%InboundEvent{event_type: :charge_paid} = event) do
    with {:ok, charge} <- find_charge(event, txid: reference(event, "txid")) do
      transition(charge, :mark_paid, [:pending, :expired], :paid, %{
        paid_amount_cents: event.amount_cents,
        end_to_end_id: reference(event, "end_to_end_id"),
        payer_info: event.payer
      })
    end
  end

  def apply(%InboundEvent{event_type: :charge_refunded} = event) do
    with {:ok, charge} <- find_charge(event, end_to_end_id: reference(event, "end_to_end_id")) do
      transition(charge, :mark_refunded, [:paid], :refunded, %{})
    end
  end

  def apply(%InboundEvent{event_type: :payout_completed} = event) do
    with {:ok, payout} <- find_payout(event) do
      transition(payout, :mark_completed, [:authorized, :processing], :completed, %{
        end_to_end_id: reference(event, "end_to_end_id")
      })
    end
  end

  def apply(%InboundEvent{event_type: :payout_failed} = event) do
    with {:ok, payout} <- find_payout(event) do
      transition(payout, :mark_failed, [:created, :authorized, :processing], :failed, %{
        failure_code: event.error_code,
        failure_reason: event.error_message
      })
    end
  end

  def apply(%InboundEvent{event_type: :payout_refunded} = event) do
    with {:ok, payout} <- find_payout(event) do
      transition(payout, :mark_returned, [:completed], :returned, %{})
    end
  end

  defp reference(event, key), do: event.reference[key] || event.reference[String.to_atom(key)]

  defp find_charge(_event, [{_field, nil}]), do: {:ignored, "event without charge reference"}

  defp find_charge(event, txid: txid) do
    Charge
    |> Ash.Query.filter(txid == ^txid and provider_id == ^event.provider_id)
    |> Ash.read_one!(authorize?: false)
    |> found("charge")
  end

  defp find_charge(event, end_to_end_id: e2e) do
    Charge
    |> Ash.Query.filter(end_to_end_id == ^e2e and provider_id == ^event.provider_id)
    |> Ash.read_one!(authorize?: false)
    |> found("charge")
  end

  # O pagamento é achado pelo nosso id (external_id enviado ao provedor) ou
  # pela referência da intenção no provedor.
  defp find_payout(event) do
    by_id =
      with id when is_binary(id) <- reference(event, "external_id"),
           {:ok, uuid} <- Ecto.UUID.cast(id) do
        Payout
        |> Ash.Query.filter(id == ^uuid and provider_id == ^event.provider_id)
        |> Ash.read_one!(authorize?: false)
      else
        _ -> nil
      end

    by_ref =
      by_id ||
        with provider_ref when is_binary(provider_ref) <-
               reference(event, "provider_ref") || reference(event, "external_id") do
          Payout
          |> Ash.Query.filter(provider_ref == ^provider_ref and provider_id == ^event.provider_id)
          |> Ash.read_one!(authorize?: false)
        end

    found(by_ref, "payout")
  end

  defp found(nil, what), do: {:ignored, "#{what} not found"}
  defp found(record, _what), do: {:ok, record}

  defp transition(record, action, from, to, params) do
    cond do
      record.status == to ->
        {:processed, "already #{to}"}

      record.status in from ->
        record |> Ash.Changeset.for_update(action, params, authorize?: false) |> Ash.update!()
        {:processed, "#{record.status} -> #{to}"}

      true ->
        {:ignored, "cannot go from #{record.status} to #{to}"}
    end
  end
end
