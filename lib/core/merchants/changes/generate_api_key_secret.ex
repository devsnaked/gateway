defmodule Core.Merchants.Changes.GenerateApiKeySecret do
  @moduledoc "Gera o segredo da chave, guarda hash + prefixo e devolve o segredo em metadata."
  use Ash.Resource.Change

  @impl true
  def change(changeset, _opts, _context) do
    mode = Ash.Changeset.get_attribute(changeset, :mode) || :test
    secret = Core.Merchants.ApiKeys.generate_secret(mode)

    changeset
    |> Ash.Changeset.force_change_attribute(:secret_hash, Core.Merchants.ApiKeys.hash(secret))
    |> Ash.Changeset.force_change_attribute(
      :prefix,
      String.slice(secret, 0, Core.Merchants.ApiKey.prefix_length())
    )
    |> Ash.Changeset.after_action(fn _changeset, key ->
      {:ok, Ash.Resource.put_metadata(key, :secret, secret)}
    end)
  end
end
