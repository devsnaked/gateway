defmodule Core.Payments.Changes.SyncPayout do
  @moduledoc "Consulta o provedor e aplica o status de um pagamento em processamento."
  use Ash.Resource.Change

  alias Core.Payments.Changes.ApplyProviderPayoutStatus

  @impl true
  def change(changeset, _opts, _context) do
    Ash.Changeset.before_action(changeset, fn changeset ->
      payout = changeset.data
      provider = Ash.get!(Core.Providers.Provider, payout.provider_id, authorize?: false)

      case Core.Providers.adapter(provider).get_payout(
             Core.Providers.config(provider),
             payout.provider_ref
           ) do
        {:ok, result} ->
          ApplyProviderPayoutStatus.apply(changeset, result, default: :processing)

        {:error, error} ->
          Ash.Changeset.add_error(changeset, field: :base, message: Exception.message(error))
      end
    end)
  end
end
