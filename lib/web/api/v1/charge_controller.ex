defmodule Web.Api.V1.ChargeController do
  use Web, :controller
  use OpenApiSpex.ControllerSpecs

  alias Core.Payments
  alias Web.Api.V1.{Errors, Listing, Schemas}

  @create_fields ~w(amount_cents description external_id expires_in_seconds payer)
  @statuses [:pending, :paid, :expired, :failed, :refunded]

  tags ["Cobranças (Pix cash-in)"]

  operation(:create,
    summary: "Criar cobrança Pix",
    description:
      "Emite um QR Code dinâmico no provedor do cliente. Repetir o mesmo `external_id` com os mesmos dados devolve a mesma cobrança.",
    request_body: {"Cobrança", "application/json", Schemas.ChargeCreate, required: true},
    responses: [
      created: {"Cobrança criada (ou existente)", "application/json", Schemas.Charge},
      unauthorized: {"Chave ausente ou inválida", "application/json", Schemas.Error},
      forbidden: {"Chave sem charges.create", "application/json", Schemas.Error},
      conflict: {"external_id já usado com outros dados", "application/json", Schemas.Error},
      unprocessable_entity: {"Dados inválidos", "application/json", Schemas.Error}
    ]
  )

  def create(conn, params) do
    case Payments.create_charge(Map.take(params, @create_fields), actor: conn.assigns.api_key) do
      {:ok, charge} -> conn |> put_status(:created) |> json(Payments.Public.data(charge))
      {:error, error} -> Errors.from_ash(conn, error)
    end
  end

  operation(:show,
    summary: "Consultar cobrança",
    parameters: [id: [in: :path, type: :string, description: "Id da cobrança"]],
    responses: [
      ok: {"Cobrança", "application/json", Schemas.Charge},
      not_found: {"Não encontrada", "application/json", Schemas.Error}
    ]
  )

  def show(conn, %{"id" => id}) do
    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, charge} <- Payments.get_charge(id, actor: conn.assigns.api_key) do
      json(conn, Payments.Public.data(charge))
    else
      :error -> Errors.render(conn, :not_found)
      {:error, error} -> Errors.from_ash(conn, error)
    end
  end

  operation(:index,
    summary: "Listar cobranças",
    parameters: [
      status: [in: :query, type: :string, description: "Filtra por status"],
      external_id: [in: :query, type: :string],
      limit: [in: :query, type: :integer, description: "1 a 100 (padrão 20)"],
      cursor: [in: :query, type: :string, description: "next_cursor da página anterior"]
    ],
    responses: [ok: {"Página de cobranças", "application/json", Schemas.ChargeList}]
  )

  def index(conn, params), do: Listing.respond(conn, Payments.Charge, params, @statuses)
end
