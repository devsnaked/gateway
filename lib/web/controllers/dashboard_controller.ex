defmodule Web.DashboardController do
  use Web, :controller

  plug Web.Plugs.RequirePermission, "dashboard.view"

  def index(conn, _params) do
    conn
    |> assign(:page_title, gettext("Dashboard"))
    |> render_inertia("Dashboard/Index")
  end
end
