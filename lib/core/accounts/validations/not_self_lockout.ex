defmodule Core.Accounts.Validations.NotSelfLockout do
  @moduledoc "O usuário não pode desativar a si mesmo nem trocar o próprio papel."
  use Ash.Resource.Validation

  @impl true
  def validate(changeset, _opts, %{actor: %{id: actor_id}}) when actor_id == changeset.data.id do
    cond do
      Ash.Changeset.get_attribute(changeset, :active) == false ->
        {:error, field: :active, message: "you cannot deactivate your own user"}

      Ash.Changeset.changing_attribute?(changeset, :role_id) ->
        {:error, field: :role_id, message: "you cannot change your own role"}

      true ->
        :ok
    end
  end

  def validate(_changeset, _opts, _context), do: :ok
end
