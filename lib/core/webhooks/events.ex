defmodule Core.Webhooks.Events do
  @moduledoc "Catálogo de eventos que o gateway envia aos clientes."

  @events ~w(
    charge.created
    charge.paid
    charge.expired
    charge.failed
    charge.refunded
    payout.processing
    payout.completed
    payout.failed
    payout.returned
  )

  @spec all() :: [String.t()]
  def all, do: @events

  @spec valid?(String.t()) :: boolean()
  def valid?(event), do: event in @events
end
