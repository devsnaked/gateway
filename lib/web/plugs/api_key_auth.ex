defmodule Web.Plugs.ApiKeyAuth do
  @moduledoc """
  Autentica a API v1 por `Authorization: Bearer gw_...`. A chave (com o
  cliente) vira o ator do Ash; sem chave, chave inválida, revogada ou de
  cliente suspenso → 401.
  """
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    with ["Bearer " <> secret] <- get_req_header(conn, "authorization"),
         {:ok, key} <- Core.Merchants.ApiKeys.authenticate(String.trim(secret)) do
      conn
      |> assign(:api_key, key)
      |> Ash.PlugHelpers.set_actor(key)
    else
      _ -> conn |> Web.Api.V1.Errors.render(:unauthorized) |> halt()
    end
  end
end
