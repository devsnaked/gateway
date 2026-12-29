defmodule Core.Webhooks.Changes.GenerateSecret do
  @moduledoc """
  Gera um secret novo (ignora qualquer valor enviado), entrega-o ao AshCloak
  como argumento para ser cifrado e devolve o texto em metadata.
  """
  use Ash.Resource.Change

  @impl true
  def change(changeset, _opts, _context) do
    secret = "whsec_" <> Base.url_encode64(:crypto.strong_rand_bytes(32), padding: false)

    changeset
    |> Ash.Changeset.force_set_argument(:secret, secret)
    |> Ash.Changeset.after_action(fn _changeset, endpoint ->
      {:ok, Ash.Resource.put_metadata(endpoint, :secret, secret)}
    end)
  end
end
