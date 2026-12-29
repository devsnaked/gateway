defmodule Core.Authz.Checks.CanAccess do
  @moduledoc """
  Autoriza leitura/alteração de registros conforme permissão e escopo:

    * ator da plataforma com a permissão: todos os registros;
    * ator de cliente com a permissão: só registros do próprio cliente
      (`merchant_field`, padrão `:merchant_id`);
    * sem a permissão: nenhum registro.

      authorize_if {Core.Authz.Checks.CanAccess, permission: "charges.read"}
      authorize_if {Core.Authz.Checks.CanAccess, permission: "merchants.read", merchant_field: :id}
  """
  use Ash.Policy.FilterCheck

  @impl true
  def describe(opts) do
    "actor has permission #{opts[:permission]} for the record's merchant"
  end

  @impl true
  def filter(actor, _context, opts) do
    field = Keyword.get(opts, :merchant_field, :merchant_id)

    cond do
      not Core.Authz.can?(actor, Keyword.fetch!(opts, :permission)) ->
        false

      Core.Authz.scope(actor) == :platform ->
        true

      merchant_id = Core.Authz.merchant_id(actor) ->
        expr(^ref(field) == ^merchant_id)

      true ->
        false
    end
  end
end
