defmodule Core.Payments.Changes.SetMode do
  @moduledoc """
  Modo da operação (`:live`/`:test`): chave de API impõe o próprio modo;
  usuário do painel escolhe (padrão `:test`).
  """
  use Ash.Resource.Change

  @impl true
  def change(changeset, _opts, %{actor: %Core.Merchants.ApiKey{mode: mode}}) do
    Ash.Changeset.force_change_attribute(changeset, :mode, mode)
  end

  def change(changeset, _opts, _context) do
    if Ash.Changeset.get_attribute(changeset, :mode),
      do: changeset,
      else: Ash.Changeset.force_change_attribute(changeset, :mode, :test)
  end
end
