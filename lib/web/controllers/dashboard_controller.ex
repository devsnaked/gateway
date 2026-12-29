defmodule Web.DashboardController do
  use Web, :controller

  require Ash.Query

  alias Core.Payments.{Charge, Payout}
  alias Web.Serializers.Payments, as: Serializer

  plug Web.Plugs.RequirePermission, "dashboard.view"

  @period_days 30
  # Datas do gráfico no horário de Brasília (sem horário de verão desde 2019)
  @utc_offset_seconds -3 * 3600

  def index(conn, _params) do
    actor = conn.assigns.current_user

    conn
    |> assign(:page_title, gettext("Dashboard"))
    |> assign_prop(:period_days, @period_days)
    |> assign_prop(:stats, inertia_defer(fn -> stats(actor) end, "stats"))
    |> assign_prop(:series, inertia_defer(fn -> series(actor) end, "series"))
    |> assign_prop(:recent, inertia_defer(fn -> recent(actor) end, "recent"))
    |> render_inertia("Dashboard/Index")
  end

  # Indicadores dos últimos 30 dias (e do período anterior, para a variação),
  # só das áreas que o usuário pode ver e dos clientes que ele enxerga.
  defp stats(actor) do
    now = DateTime.utc_now()
    since = DateTime.add(now, -@period_days, :day)
    before = DateTime.add(since, -@period_days, :day)

    %{
      charges:
        if(Core.Authz.can?(actor, "charges.read"),
          do: totals(Charge, :paid, {since, now}, {before, since}, actor)
        ),
      payouts:
        if(Core.Authz.can?(actor, "payouts.read"),
          do: totals(Payout, :completed, {since, now}, {before, since}, actor)
        )
    }
  end

  defp totals(resource, done_status, {from, to}, {prev_from, prev_to}, actor) do
    period = Ash.Query.filter(resource, inserted_at >= ^from and inserted_at < ^to)
    done = Ash.Query.filter(period, status == ^done_status)

    previous_done =
      Ash.Query.filter(
        resource,
        inserted_at >= ^prev_from and inserted_at < ^prev_to and status == ^done_status
      )

    %{
      count: Ash.count!(period, actor: actor),
      done_count: Ash.count!(done, actor: actor),
      done_amount_cents: Ash.sum!(done, :amount_cents, actor: actor) || 0,
      previous_done_amount_cents: Ash.sum!(previous_done, :amount_cents, actor: actor) || 0,
      failed_count: Ash.count!(Ash.Query.filter(period, status == :failed), actor: actor)
    }
  end

  # Volume diário concluído (cobranças pagas e pagamentos concluídos), um ponto
  # por dia do período, inclusive dias sem movimento.
  defp series(actor) do
    today = local_date(DateTime.utc_now())
    days = Enum.map((@period_days - 1)..0//-1, &Date.add(today, -&1))
    since = DateTime.add(DateTime.utc_now(), -@period_days, :day)

    charges =
      if Core.Authz.can?(actor, "charges.read"),
        do: daily(Charge, [:paid, :refunded], since, actor),
        else: %{}

    payouts =
      if Core.Authz.can?(actor, "payouts.read"),
        do: daily(Payout, [:completed, :returned], since, actor),
        else: %{}

    Enum.map(days, fn day ->
      %{
        date: Date.to_iso8601(day),
        charges_cents: Map.get(charges, day, 0),
        payouts_cents: Map.get(payouts, day, 0)
      }
    end)
  end

  defp daily(resource, statuses, since, actor) do
    resource
    |> Ash.Query.filter(inserted_at >= ^since and status in ^statuses)
    |> Ash.Query.select([:inserted_at, :amount_cents])
    |> Ash.read!(actor: actor)
    |> Enum.group_by(&local_date(&1.inserted_at), & &1.amount_cents)
    |> Map.new(fn {day, amounts} -> {day, Enum.sum(amounts)} end)
  end

  defp local_date(datetime),
    do: datetime |> DateTime.add(@utc_offset_seconds) |> DateTime.to_date()

  defp recent(actor) do
    %{
      charges: if(Core.Authz.can?(actor, "charges.read"), do: latest(Charge, actor)),
      payouts: if(Core.Authz.can?(actor, "payouts.read"), do: latest(Payout, actor))
    }
  end

  defp latest(resource, actor) do
    resource
    |> Ash.Query.sort(inserted_at: :desc)
    |> Ash.Query.limit(5)
    |> Ash.read!(actor: actor)
    |> Serializer.records(actor)
  end
end
