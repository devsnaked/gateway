defmodule Core.Webhooks.Validations.Events do
  @moduledoc "Ao menos um evento, todos do catálogo `Core.Webhooks.Events`."
  use Ash.Resource.Validation

  @impl true
  def validate(changeset, _opts, _context) do
    events = Ash.Changeset.get_attribute(changeset, :events) || []

    cond do
      events == [] ->
        {:error, field: :events, message: "select at least one event"}

      (invalid = Enum.reject(events, &Core.Webhooks.Events.valid?/1)) != [] ->
        {:error,
         field: :events, message: "unknown events: %{invalid}", invalid: Enum.join(invalid, ", ")}

      true ->
        :ok
    end
  end
end
