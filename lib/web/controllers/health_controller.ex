defmodule Web.HealthController do
  @moduledoc """
  Health check da API: responde 200 quando o banco responde, 503 caso contrário.
  Usado pelo healthcheck do Docker e por balanceadores.
  """
  use Web, :controller

  def show(conn, _params) do
    case Ecto.Adapters.SQL.query(Core.Repo, "SELECT 1", []) do
      {:ok, _} ->
        json(conn, %{status: "ok", database: "ok"})

      {:error, _} ->
        conn
        |> put_status(:service_unavailable)
        |> json(%{status: "error", database: "unavailable"})
    end
  end
end
