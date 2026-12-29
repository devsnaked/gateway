defmodule Core.Webhooks.Changes.ApplyInboundEvent do
  @moduledoc "Aplica o evento (na mesma transação) e registra o resultado."
  use Ash.Resource.Change

  @impl true
  def change(changeset, _opts, _context) do
    Ash.Changeset.before_action(changeset, fn changeset ->
      {status, result} = Core.Webhooks.Inbound.apply(changeset.data)

      changeset
      |> Ash.Changeset.force_change_attribute(:status, status)
      |> Ash.Changeset.force_change_attribute(:result, result)
      |> Ash.Changeset.force_change_attribute(:processed_at, DateTime.utc_now())
    end)
  end
end
