defmodule Core.Payments.Changes.ApplyProviderPayoutStatus do
  @moduledoc """
  Traduz o status da intenção no provedor para o status do pagamento.
  Status intermediários do provedor (`pending`, `authorized`) mantêm o
  `default` informado pelo chamador.
  """

  @spec apply(Ash.Changeset.t(), map(), keyword()) :: Ash.Changeset.t()
  def apply(changeset, result, opts) do
    {status, extra} =
      case result.status do
        :completed ->
          {:completed, completed_at: DateTime.utc_now(), end_to_end_id: result.end_to_end_id}

        status when status in [:failed, :cancelled] ->
          {:failed, failure_code: result.error_code, failure_reason: result.error_message}

        _ ->
          {Keyword.fetch!(opts, :default), []}
      end

    Enum.reduce([status: status] ++ extra, changeset, fn
      {_key, nil}, changeset -> changeset
      {key, value}, changeset -> Ash.Changeset.force_change_attribute(changeset, key, value)
    end)
  end
end
