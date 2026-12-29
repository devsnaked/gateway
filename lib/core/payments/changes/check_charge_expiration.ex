defmodule Core.Payments.Changes.CheckChargeExpiration do
  @moduledoc """
  Para cobrança vencida, pergunta ao provedor antes de expirar: se o Pix foi
  pago (e o webhook se perdeu), marca como paga; senão, `:expired`. Erro do
  provedor falha a ação e o AshOban tenta de novo.
  """
  use Ash.Resource.Change

  @impl true
  def change(changeset, _opts, _context) do
    Ash.Changeset.before_action(changeset, fn changeset ->
      charge = changeset.data
      provider = Ash.get!(Core.Providers.Provider, charge.provider_id, authorize?: false)

      case Core.Providers.adapter(provider).get_charge(
             Core.Providers.config(provider),
             charge.txid
           ) do
        {:ok, %{status: :paid}} ->
          changeset
          |> Ash.Changeset.force_change_attribute(:status, :paid)
          |> Ash.Changeset.force_change_attribute(:paid_at, DateTime.utc_now())
          |> Ash.Changeset.force_change_attribute(:paid_amount_cents, charge.amount_cents)

        {:ok, _} ->
          Ash.Changeset.force_change_attribute(changeset, :status, :expired)

        {:error, error} ->
          Ash.Changeset.add_error(changeset, field: :base, message: Exception.message(error))
      end
    end)
  end
end
