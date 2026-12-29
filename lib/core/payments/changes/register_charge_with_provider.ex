defmodule Core.Payments.Changes.RegisterChargeWithProvider do
  @moduledoc """
  Depois do commit da cobrança, emite o QR no provedor (fora da transação do
  banco). Sucesso grava copia e cola e vencimento; recusa do provedor deixa a
  cobrança `:failed` com o motivo. O chamador recebe a cobrança atualizada.
  """
  use Ash.Resource.Change

  alias Core.Payments.Charge

  @impl true
  def change(changeset, _opts, _context) do
    Ash.Changeset.after_transaction(changeset, fn
      _changeset, {:ok, %Charge{} = charge} -> {:ok, register(charge)}
      _changeset, error -> error
    end)
  end

  defp register(charge) do
    provider = Ash.get!(Core.Providers.Provider, charge.provider_id, authorize?: false)

    params = %{
      txid: charge.txid,
      amount_cents: charge.amount_cents,
      expires_in_seconds: charge.expires_in_seconds,
      description: charge.description,
      payer: payer(charge.payer)
    }

    case Core.Providers.adapter(provider).create_charge(Core.Providers.config(provider), params) do
      {:ok, result} ->
        update(charge, :registered, %{
          pix_copy_paste: result.pix_copy_paste,
          expires_at:
            result.expires_at || DateTime.add(charge.inserted_at, charge.expires_in_seconds)
        })

      {:error, error} ->
        update(charge, :mark_failed, %{failure_reason: Exception.message(error)})
    end
  end

  defp update(charge, action, params) do
    charge
    |> Ash.Changeset.for_update(action, params, authorize?: false)
    |> Ash.update!()
  end

  defp payer(nil), do: nil

  defp payer(payer) do
    %{
      name: payer["name"] || payer[:name],
      document: Core.Documents.normalize(payer["document"] || payer[:document]),
      email: payer["email"] || payer[:email]
    }
  end
end
