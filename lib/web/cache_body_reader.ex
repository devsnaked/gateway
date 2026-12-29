defmodule Web.CacheBodyReader do
  @moduledoc """
  Guarda o corpo bruto da requisição em `conn.assigns.raw_body` para as rotas
  de webhook de provedor (a assinatura pode depender dos bytes exatos).
  Nas demais rotas só repassa a leitura.
  """

  def read_body(%Plug.Conn{request_path: "/webhooks/" <> _} = conn, opts) do
    with {:ok, body, conn} <- Plug.Conn.read_body(conn, opts) do
      {:ok, body, Plug.Conn.assign(conn, :raw_body, (conn.assigns[:raw_body] || "") <> body)}
    end
  end

  def read_body(conn, opts), do: Plug.Conn.read_body(conn, opts)
end
