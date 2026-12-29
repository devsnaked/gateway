defmodule Web.HomeController do
  @moduledoc "Página inicial pública (apresentação do gateway e acesso ao painel)."
  use Web, :controller

  def index(conn, _params), do: render_inertia(conn, "Home")
end
