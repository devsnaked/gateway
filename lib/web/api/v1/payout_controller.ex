defmodule Web.Api.V1.PayoutController do
  use Web, :controller
  use OpenApiSpex.ControllerSpecs

  alias Core.Payments
  alias Web.Api.V1.{Errors, Listing, Schemas}

  @create_fields ~w(amount_cents key_type key description external_id)
  @statuses [:created, :authorized, :processing, :completed, :failed, :returned]

  tags ["Pagamentos (Pix cash-out)"]

  operation(:create,
    summary: "Criar pagamento Pix por chave",
    description:
      "Cria a intenção no provedor e confirma de forma assíncrona; acompanhe pelo status ou pelos webhooks payout.*. Repetir o `external_id` com os mesmos dados devolve o mesmo pagamento.",
    request_body: {"Pagamento", "application/json", Schemas.PayoutCreate, required: true},
    responses: [
      created: {"Pagamento criado (ou existente)", "application/json", Schemas.Payout},
      unauthorized: {"Chave ausente ou inválida", "application/json", Schemas.Error},
      forbidden: {"Chave sem payouts.create", "application/json", Schemas.Error},
      conflict: {"external_id já usado com outros dados", "application/json", Schemas.Error},
      unprocessable_entity: {"Dados inválidos", "application/json", Schemas.Error}
    ]
  )

  def create(conn, params) do
    with {:ok, params} <- cast_key_type(Map.take(params, @create_fields)),
         {:ok, payout} <- Payments.create_payout(params, actor: conn.assigns.api_key) do
      conn |> put_status(:created) |> json(Payments.Public.data(payout))
    else
      {:error, :key_type} ->
        Errors.render(conn, :validation_error, nil, %{
          "key_type" => Web.ErrorTranslator.translate("is invalid")
        })

      {:error, error} ->
        Errors.from_ash(conn, error)
    end
  end

  # key_type vem como texto livre; só os tipos conhecidos viram átomo.
  defp cast_key_type(%{"key_type" => type} = params) do
    case Enum.find(Core.Payments.PixKeys.types(), &(to_string(&1) == type)) do
      nil -> {:error, :key_type}
      atom -> {:ok, %{params | "key_type" => atom}}
    end
  end

  defp cast_key_type(params), do: {:ok, params}

  operation(:show,
    summary: "Consultar pagamento",
    parameters: [id: [in: :path, type: :string, description: "Id do pagamento"]],
    responses: [
      ok: {"Pagamento", "application/json", Schemas.Payout},
      not_found: {"Não encontrado", "application/json", Schemas.Error}
    ]
  )

  def show(conn, %{"id" => id}) do
    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, payout} <- Payments.get_payout(id, actor: conn.assigns.api_key) do
      json(conn, Payments.Public.data(payout))
    else
      :error -> Errors.render(conn, :not_found)
      {:error, error} -> Errors.from_ash(conn, error)
    end
  end

  operation(:index,
    summary: "Listar pagamentos",
    parameters: [
      status: [in: :query, type: :string],
      external_id: [in: :query, type: :string],
      limit: [in: :query, type: :integer],
      cursor: [in: :query, type: :string]
    ],
    responses: [ok: {"Página de pagamentos", "application/json", Schemas.PayoutList}]
  )

  def index(conn, params), do: Listing.respond(conn, Payments.Payout, params, @statuses)
end
