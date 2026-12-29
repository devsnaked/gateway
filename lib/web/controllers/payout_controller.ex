defmodule Web.PayoutController do
  use Web, :controller

  alias Core.Payments.Payout
  alias Web.Panel
  alias Web.Serializers.Payments, as: Serializer

  plug Web.Plugs.RequirePermission, "payouts.read"

  @statuses [:created, :authorized, :processing, :completed, :failed, :returned]

  def index(conn, params) do
    actor = conn.assigns.current_user

    conn
    |> assign(:page_title, gettext("Payouts"))
    |> assign_prop(:filters, Map.take(params, ~w(status merchant_id q)))
    |> assign_prop(:merchants, inertia_defer(fn -> merchant_options(actor) end))
    |> assign_prop(
      :payouts,
      inertia_defer(fn ->
        Payout
        |> Panel.merchant_filter(params, actor)
        |> Panel.status_filter(params, @statuses)
        |> Panel.search_filter(params, [
          :external_id,
          :key,
          :description,
          :end_to_end_id,
          {[:merchant], :name}
        ])
        |> Panel.page(params, actor, &Serializer.records(&1, actor))
      end)
    )
    |> render_inertia("Payouts/Index")
  end

  def show(conn, %{"id" => id}) do
    actor = conn.assigns.current_user

    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, payout} <- Core.Payments.get_payout(id, actor: actor) do
      conn
      |> assign(:page_title, gettext("Payout"))
      |> assign_prop(:id, payout.id)
      |> assign_prop(:payout, inertia_defer(fn -> Serializer.record(payout, actor) end))
      |> render_inertia("Payouts/Show")
    else
      _ -> Panel.not_found(conn)
    end
  end

  defp merchant_options(actor) do
    if Core.Authz.scope(actor) == :platform, do: Panel.merchant_options(actor), else: []
  end
end
