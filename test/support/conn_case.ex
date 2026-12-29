defmodule Web.ConnCase do
  @moduledoc """
  This module defines the test case to be used by
  tests that require setting up a connection.

  Such tests rely on `Phoenix.ConnTest` and also
  import other functionality to make it easier
  to build common data structures and query the data layer.

  Finally, if the test case interacts with the database,
  we enable the SQL sandbox, so changes done to the database
  are reverted at the end of every test. If you are using
  PostgreSQL, you can even run database tests asynchronously
  by setting `use Web.ConnCase, async: true`, although
  this option is not recommended for other databases.
  """

  use ExUnit.CaseTemplate

  using do
    quote do
      # The default endpoint for testing
      @endpoint Web.Endpoint

      use Web, :verified_routes

      # Import conveniences for testing with connections
      import Plug.Conn
      import Phoenix.ConnTest
      import Web.ConnCase
      import Core.Fixtures
      import Inertia.Testing
    end
  end

  setup tags do
    Core.DataCase.setup_sandbox(tags)
    {:ok, conn: Phoenix.ConnTest.build_conn()}
  end

  @doc "Faz login pelo fluxo real e devolve a conexão reciclada (com o cookie de sessão)."
  def log_in(conn, user, password \\ Core.Fixtures.password()) do
    conn
    |> Phoenix.ConnTest.dispatch(Web.Endpoint, :post, "/login", %{
      "email" => to_string(user.email),
      "password" => password
    })
    |> Phoenix.ConnTest.recycle()
  end

  @doc """
  Abre a página (GET normal) e depois busca as deferred props `props` como o
  front faz (visita parcial do Inertia). Devolve `{conn_da_pagina, props_resolvidas}`.
  """
  def deferred(conn, path, props) do
    page = Phoenix.ConnTest.dispatch(conn, Web.Endpoint, :get, path)
    %{component: component} = Inertia.Testing.inertia_page(page)
    [_, version] = Regex.run(~r/"version":"([^"]*)"/, page.resp_body)

    partial =
      conn
      |> Phoenix.ConnTest.recycle()
      |> Plug.Conn.put_req_header("x-inertia", "true")
      |> Plug.Conn.put_req_header("x-inertia-version", to_string(version))
      |> Plug.Conn.put_req_header("x-inertia-partial-component", component)
      |> Plug.Conn.put_req_header("x-inertia-partial-data", Enum.join(props, ","))
      |> Phoenix.ConnTest.dispatch(Web.Endpoint, :get, path)

    {page, Phoenix.ConnTest.json_response(partial, 200)["props"]}
  end
end
