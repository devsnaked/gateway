defmodule Core.Payments.Validations.PixKey do
  @moduledoc "A chave Pix (`key`) é válida para o tipo (`key_type`)."
  use Ash.Resource.Validation

  @impl true
  def validate(changeset, _opts, _context) do
    type = Ash.Changeset.get_attribute(changeset, :key_type)
    key = Ash.Changeset.get_attribute(changeset, :key)

    if is_nil(type) or is_nil(key) or Core.Payments.PixKeys.valid?(type, key),
      do: :ok,
      else: {:error, field: :key, message: "invalid pix key for type %{type}", type: type}
  end
end
