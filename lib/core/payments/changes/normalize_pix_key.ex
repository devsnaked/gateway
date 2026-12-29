defmodule Core.Payments.Changes.NormalizePixKey do
  @moduledoc "Normaliza a chave Pix conforme o tipo antes de validar e gravar."
  use Ash.Resource.Change

  @impl true
  def change(changeset, _opts, _context) do
    type = Ash.Changeset.get_attribute(changeset, :key_type)

    case Ash.Changeset.fetch_change(changeset, :key) do
      {:ok, key} when is_binary(key) and type in [:cpf, :cnpj, :email, :phone, :evp] ->
        Ash.Changeset.force_change_attribute(
          changeset,
          :key,
          Core.Payments.PixKeys.normalize(type, key)
        )

      _ ->
        changeset
    end
  end
end
