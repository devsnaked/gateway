defmodule Web.ApiSpec do
  @moduledoc "Especificação OpenAPI da API v1 (gerada a partir das rotas e das operações dos controllers)."
  alias OpenApiSpex.{Components, Info, OpenApi, Paths, SecurityScheme, Server}

  @behaviour OpenApi

  @impl OpenApi
  def spec do
    %OpenApi{
      servers: [Server.from_endpoint(Web.Endpoint)],
      info: %Info{
        title: "Gateway API",
        version: "1.0",
        description: """
        API de pagamentos Pix. Autentique com `Authorization: Bearer <chave>`.
        Chaves `gw_test_` operam em sandbox e `gw_live_` em produção.
        Valores sempre em centavos. Use `external_id` para tornar a criação idempotente.
        Mudanças de status chegam por webhook (assinatura `x-gateway-signature`).
        """
      },
      paths:
        Web.Router
        |> Paths.from_router()
        |> Map.filter(fn {path, _} -> String.starts_with?(path, "/api/v1/") end),
      components: %Components{
        securitySchemes: %{"api_key" => %SecurityScheme{type: "http", scheme: "bearer"}}
      },
      security: [%{"api_key" => []}]
    }
    |> OpenApiSpex.resolve_schema_modules()
  end
end
