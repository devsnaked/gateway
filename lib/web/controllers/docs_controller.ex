defmodule Web.DocsController do
  @moduledoc "Documentação de integração da API v1 (só para usuários logados)."
  use Web, :controller

  def index(conn, _params) do
    conn
    |> assign(:page_title, gettext("Documentation"))
    |> assign_prop(:base_url, Web.Endpoint.url() <> "/api/v1")
    |> render_inertia("Docs/Index")
  end
end
