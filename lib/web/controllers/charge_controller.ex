defmodule Web.ChargeController do
  use Web, :controller

  alias Core.Payments.Charge
  alias Web.Panel
  alias Web.Serializers.Payments, as: Serializer

  plug Web.Plugs.RequirePermission, "charges.read"

  @statuses [:pending, :paid, :expired, :failed, :refunded]

  def index(conn, params) do
    actor = conn.assigns.current_user

    conn
    |> assign(:page_title, gettext("Charges"))
    |> assign_prop(:filters, Map.take(params, ~w(status merchant_id q)))
    |> assign_prop(:merchants, inertia_defer(fn -> merchant_options(actor) end))
    |> assign_prop(
      :charges,
      inertia_defer(fn ->
        Charge
        |> Panel.merchant_filter(params, actor)
        |> Panel.status_filter(params, @statuses)
        |> Panel.search_filter(params, [
          :external_id,
          :txid,
          :description,
          :end_to_end_id,
          {[:merchant], :name}
        ])
        |> Panel.page(params, actor, &Serializer.records(&1, actor))
      end)
    )
    |> render_inertia("Charges/Index")
  end

  def show(conn, %{"id" => id}) do
    actor = conn.assigns.current_user

    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, charge} <- Core.Payments.get_charge(id, actor: actor) do
      conn
      |> assign(:page_title, gettext("Charge"))
      |> assign_prop(:id, charge.id)
      |> assign_prop(:charge, inertia_defer(fn -> Serializer.record(charge, actor) end))
      |> render_inertia("Charges/Show")
    else
      _ -> Panel.not_found(conn)
    end
  end

  defp merchant_options(actor) do
    if Core.Authz.scope(actor) == :platform, do: Panel.merchant_options(actor), else: []
  end
end
