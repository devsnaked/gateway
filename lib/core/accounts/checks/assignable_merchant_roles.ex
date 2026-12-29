defmodule Core.Accounts.Checks.AssignableMerchantRoles do
  @moduledoc """
  Usuários de cliente que gerenciam usuários (`users.manage`) enxergam apenas
  os papéis de escopo `:merchant`, que são os que podem atribuir.
  """
  use Ash.Policy.FilterCheck

  @impl true
  def describe(_opts), do: "merchant actor managing users sees merchant roles"

  @impl true
  def filter(actor, _context, _opts) do
    if Core.Authz.scope(actor) == :merchant and Core.Authz.can?(actor, "users.manage") do
      expr(scope == :merchant)
    else
      false
    end
  end
end
