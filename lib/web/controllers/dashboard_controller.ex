defmodule Web.DashboardController do
  use Web, :controller

  require Ash.Query

  alias Core.Payments.{Charge, Payout}
  alias Web.Serializers.Payments, as: Serializer

  plug Web.Plugs.RequirePermission, "dashboard.view"

  @period_days 30

  def index(conn, _params) do
    actor = conn.assigns.current_user

    conn
    |> assign(:page_title, gettext("Dashboard"))
    |> assign_prop(:period_days, @period_days)
    |> assign_prop(:stats, inertia_defer(fn -> stats(actor) end, "stats"))
    |> assign_prop(:recent, inertia_defer(fn -> recent(actor) end, "recent"))
    |> render_inertia("Dashboard/Index")
  end

  # Indicadores dos últimos 30 dias, só das áreas que o usuário pode ver (e só
  # dos clientes que ele enxerga: as policies filtram).
  defp stats(actor) do
    since = DateTime.add(DateTime.utc_now(), -@period_days, :day)

    %{
      charges:
        if(Core.Authz.can?(actor, "charges.read"), do: totals(Charge, :paid, since, actor)),
      payouts:
        if(Core.Authz.can?(actor, "payouts.read"), do: totals(Payout, :completed, since, actor))
    }
  end

  defp totals(resource, done_status, since, actor) do
    period = Ash.Query.filter(resource, inserted_at >= ^since)
    done = Ash.Query.filter(period, status == ^done_status)

    %{
      count: Ash.count!(period, actor: actor),
      done_count: Ash.count!(done, actor: actor),
      done_amount_cents: Ash.sum!(done, :amount_cents, actor: actor) || 0,
      failed_count: Ash.count!(Ash.Query.filter(period, status == :failed), actor: actor)
    }
  end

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
