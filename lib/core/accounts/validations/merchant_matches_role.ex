defmodule Core.Accounts.Validations.MerchantMatchesRole do
  @moduledoc """
  Papel de escopo `:merchant` exige cliente; papel de plataforma não pode ter
  cliente. Assim um usuário nunca fica com escopo ambíguo.
  """
  use Ash.Resource.Validation

  @impl true
  def validate(changeset, _opts, _context) do
    merchant_id = Ash.Changeset.get_attribute(changeset, :merchant_id)

    case role_scope(Ash.Changeset.get_attribute(changeset, :role_id)) do
      :merchant when is_nil(merchant_id) ->
        {:error, field: :merchant_id, message: "is required for merchant roles"}

      :platform when not is_nil(merchant_id) ->
        {:error, field: :role_id, message: "platform roles cannot belong to a merchant"}

      _ ->
        :ok
    end
  end

  defp role_scope(nil), do: nil

  defp role_scope(role_id) do
    case Ash.get(Core.Accounts.Role, role_id, authorize?: false, error?: false) do
      {:ok, %{scope: scope}} -> scope
      _ -> nil
    end
  end
end
