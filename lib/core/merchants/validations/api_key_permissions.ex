defmodule Core.Merchants.Validations.ApiKeyPermissions do
  @moduledoc "Chave de API só recebe permissões de integração, e nenhuma vazia."
  use Ash.Resource.Validation

  @impl true
  def validate(changeset, _opts, _context) do
    permissions = Ash.Changeset.get_attribute(changeset, :permissions) || []

    cond do
      permissions == [] ->
        {:error, field: :permissions, message: "select at least one permission"}

      (invalid = permissions -- Core.Authz.api_key_permissions()) != [] ->
        {:error,
         field: :permissions,
         message: "permissions not allowed for API keys: %{invalid}",
         invalid: Enum.join(invalid, ", ")}

      true ->
        :ok
    end
  end
end
