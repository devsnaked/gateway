defmodule Core.Authz.Changes.ScopeToActorMerchant do
  @moduledoc """
  Em criações, amarra o registro ao cliente do ator:

    * ator de cliente: `merchant_id` é sempre o dele (qualquer valor enviado é ignorado);
    * ator da plataforma: usa o `merchant_id` informado (com `require?: true`, obrigatório).
  """
  use Ash.Resource.Change

  @impl true
  def init(opts), do: {:ok, Keyword.put_new(opts, :require?, true)}

  @impl true
  def change(changeset, opts, %{actor: actor}) do
    case Core.Authz.scope(actor) do
      :merchant ->
        Ash.Changeset.force_change_attribute(
          changeset,
          :merchant_id,
          Core.Authz.merchant_id(actor)
        )

      _ ->
        if opts[:require?] and is_nil(Ash.Changeset.get_attribute(changeset, :merchant_id)) do
          Ash.Changeset.add_error(changeset, field: :merchant_id, message: "is required")
        else
          changeset
        end
    end
  end
end
