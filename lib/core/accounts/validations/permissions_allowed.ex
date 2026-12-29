defmodule Core.Accounts.Validations.PermissionsAllowed do
  @moduledoc "As permissões do papel existem no catálogo e cabem no escopo dele."
  use Ash.Resource.Validation

  @impl true
  def validate(changeset, _opts, _context) do
    scope = Ash.Changeset.get_attribute(changeset, :scope)
    permissions = Ash.Changeset.get_attribute(changeset, :permissions) || []

    case permissions -- Core.Authz.allowed_for(scope) do
      [] ->
        :ok

      invalid ->
        {:error,
         field: :permissions,
         message: "permissions not allowed for scope %{scope}: %{invalid}",
         scope: scope,
         invalid: Enum.join(invalid, ", ")}
    end
  end

  @impl true
  def atomic(changeset, opts, context), do: validate(changeset, opts, context)
end
