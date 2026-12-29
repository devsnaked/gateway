defmodule Core.Payments.Changes.GenerateTxid do
  @moduledoc "Gera o txid da cobrança: 32 caracteres alfanuméricos (o Pix aceita 26 a 35)."
  use Ash.Resource.Change

  @impl true
  def change(changeset, _opts, _context) do
    txid = :crypto.strong_rand_bytes(20) |> Base.encode32(padding: false)
    Ash.Changeset.force_change_attribute(changeset, :txid, txid)
  end
end
