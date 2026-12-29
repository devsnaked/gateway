defmodule Core.Payments.Changes.AuthorizePayoutWithProvider do
  @moduledoc """
  Depois do commit, cria a intenção de pagamento no provedor (nenhum dinheiro
  sai ainda) e agenda a confirmação imediata no AshOban. Recusa do provedor
  deixa o pagamento `:failed` com o motivo.
  """
  use Ash.Resource.Change

  alias Core.Payments.Payout

  @impl true
  def change(changeset, _opts, _context) do
    Ash.Changeset.after_transaction(changeset, fn
      _changeset, {:ok, %Payout{} = payout} -> {:ok, authorize(payout)}
      _changeset, error -> error
    end)
  end

  defp authorize(payout) do
    provider = Ash.get!(Core.Providers.Provider, payout.provider_id, authorize?: false)

    params = %{
      amount_cents: payout.amount_cents,
      key_type: payout.key_type,
      key: payout.key,
      external_id: payout.id,
      idempotency_key: payout.id,
      description: payout.description
    }

    case Core.Providers.adapter(provider).create_payout(Core.Providers.config(provider), params) do
      {:ok, %{status: status} = result} when status in [:failed, :cancelled] ->
        update(payout, :mark_failed, %{
          failure_code: result.error_code,
          failure_reason: result.error_message
        })

      {:ok, result} ->
        authorized =
          update(payout, :authorized, %{
            provider_ref: result.provider_ref,
            fee_cents: result.fee_cents,
            receiver: result.receiver,
            end_to_end_id: result.end_to_end_id
          })

        AshOban.run_trigger(authorized, :confirm)
        authorized

      {:error, error} ->
        update(payout, :mark_failed, %{
          failure_code: error.code,
          failure_reason: Exception.message(error)
        })
    end
  end

  defp update(payout, action, params) do
    payout
    |> Ash.Changeset.for_update(action, params, authorize?: false)
    |> Ash.update!()
  end
end
