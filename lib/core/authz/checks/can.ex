defmodule Core.Authz.Checks.Can do
  @moduledoc """
  Autoriza quando o ator tem a permissão, em qualquer escopo.

      authorize_if {Core.Authz.Checks.Can, permission: "charges.create"}

  Com `scope: :platform`, exige também ator da plataforma (use em recursos que
  clientes nunca acessam, como provedores).
  """
  use Ash.Policy.SimpleCheck

  @impl true
  def describe(opts) do
    case opts[:scope] do
      nil -> "actor has permission #{opts[:permission]}"
      scope -> "actor has permission #{opts[:permission]} in scope #{scope}"
    end
  end

  @impl true
  def match?(actor, _context, opts) do
    Core.Authz.can?(actor, Keyword.fetch!(opts, :permission)) and
      (is_nil(opts[:scope]) or Core.Authz.scope(actor) == opts[:scope])
  end
end
