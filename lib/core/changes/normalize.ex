defmodule Core.Changes.Normalize do
  @moduledoc "Aplica uma função ao valor do atributo quando ele muda (ex.: só dígitos)."
  use Ash.Resource.Change

  @impl true
  def change(changeset, opts, _context) do
    attribute = Keyword.fetch!(opts, :attribute)
    fun = Keyword.fetch!(opts, :with)

    case Ash.Changeset.fetch_change(changeset, attribute) do
      {:ok, value} when is_binary(value) ->
        Ash.Changeset.force_change_attribute(changeset, attribute, fun.(value))

      _ ->
        changeset
    end
  end
end
