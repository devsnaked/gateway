defmodule Core.Accounts.Validations.RoleWithoutUsers do
  @moduledoc "Impede remover um papel que ainda tem usuários."
  use Ash.Resource.Validation

  require Ash.Query

  @impl true
  def validate(changeset, _opts, _context) do
    role_id = changeset.data.id

    in_use? =
      Core.Accounts.User
      |> Ash.Query.filter(role_id == ^role_id)
      |> Ash.exists?(authorize?: false)

    if in_use? do
      {:error, field: :id, message: "the role has users assigned"}
    else
      :ok
    end
  end
end
