defmodule Core.Payments.Changes.ConfirmPayout do
  @moduledoc """
  Confirma a intenção no provedor (modo assíncrono). O resultado imediato
  costuma ser `:processing`; o final chega por webhook ou `:sync`.

  Erro repetível (rede, 5xx, 429) falha a ação para o AshOban tentar de novo;
  recusa definitiva marca o pagamento como `:failed`.
  """
  use Ash.Resource.Change

  alias Core.Payments.Changes.ApplyProviderPayoutStatus

  @impl true
  def change(changeset, _opts, _context) do
    Ash.Changeset.before_action(changeset, fn changeset ->
      payout = changeset.data
      provider = Ash.get!(Core.Providers.Provider, payout.provider_id, authorize?: false)

      case Core.Providers.adapter(provider).confirm_payout(
             Core.Providers.config(provider),
             payout.provider_ref
           ) do
        {:ok, result} ->
          ApplyProviderPayoutStatus.apply(changeset, result, default: :processing)

        {:error, %{retryable?: true} = error} ->
          Ash.Changeset.add_error(changeset, field: :base, message: Exception.message(error))

        {:error, error} ->
          changeset
          |> Ash.Changeset.force_change_attribute(:status, :failed)
          |> Ash.Changeset.force_change_attribute(:failure_code, error.code)
          |> Ash.Changeset.force_change_attribute(:failure_reason, Exception.message(error))
      end
    end)
  end
end
