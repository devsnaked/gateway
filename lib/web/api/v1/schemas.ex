defmodule Web.Api.V1.Schemas do
  @moduledoc "Schemas OpenAPI da API v1."
  require OpenApiSpex

  alias OpenApiSpex.Schema

  defmodule Payer do
    @moduledoc false
    OpenApiSpex.schema(%{
      title: "Payer",
      description: "Pagador esperado da cobrança.",
      type: :object,
      properties: %{
        name: %Schema{type: :string},
        document: %Schema{type: :string, description: "CPF ou CNPJ (com ou sem pontuação)"},
        email: %Schema{type: :string, format: :email}
      },
      required: [:name, :document]
    })
  end

  defmodule ChargeCreate do
    @moduledoc false
    OpenApiSpex.schema(%{
      title: "ChargeCreate",
      type: :object,
      properties: %{
        amount_cents: %Schema{type: :integer, minimum: 1, description: "Valor em centavos"},
        description: %Schema{type: :string, maxLength: 140},
        external_id: %Schema{
          type: :string,
          maxLength: 100,
          description: "Sua referência. Repetir com os mesmos dados devolve a mesma cobrança."
        },
        expires_in_seconds: %Schema{type: :integer, minimum: 60, maximum: 604_800, default: 3600},
        payer: Payer
      },
      required: [:amount_cents],
      example: %{amount_cents: 2590, description: "Pedido 42", external_id: "pedido-42"}
    })
  end

  defmodule Charge do
    @moduledoc false
    OpenApiSpex.schema(%{
      title: "Charge",
      type: :object,
      properties: %{
        id: %Schema{type: :string, format: :uuid},
        object: %Schema{type: :string, enum: ["charge"]},
        mode: %Schema{type: :string, enum: ["live", "test"]},
        status: %Schema{type: :string, enum: ["pending", "paid", "expired", "failed", "refunded"]},
        amount_cents: %Schema{type: :integer},
        paid_amount_cents: %Schema{type: :integer, nullable: true},
        description: %Schema{type: :string, nullable: true},
        external_id: %Schema{type: :string, nullable: true},
        txid: %Schema{type: :string},
        pix_copy_paste: %Schema{
          type: :string,
          nullable: true,
          description: "Pix copia e cola (gere o QR a partir dele)"
        },
        end_to_end_id: %Schema{type: :string, nullable: true},
        payer: %Schema{type: :object, nullable: true},
        payer_info: %Schema{
          type: :object,
          nullable: true,
          description: "Quem pagou, segundo o provedor"
        },
        failure_reason: %Schema{type: :string, nullable: true},
        expires_at: %Schema{type: :string, format: :"date-time", nullable: true},
        paid_at: %Schema{type: :string, format: :"date-time", nullable: true},
        refunded_at: %Schema{type: :string, format: :"date-time", nullable: true},
        created_at: %Schema{type: :string, format: :"date-time", nullable: true}
      },
      required: [:id, :object, :mode, :status, :amount_cents, :txid]
    })
  end

  defmodule PayoutCreate do
    @moduledoc false
    OpenApiSpex.schema(%{
      title: "PayoutCreate",
      type: :object,
      properties: %{
        amount_cents: %Schema{type: :integer, minimum: 1},
        key_type: %Schema{type: :string, enum: ["cpf", "cnpj", "email", "phone", "evp"]},
        key: %Schema{
          type: :string,
          description: "Chave Pix do recebedor (telefone no formato +5511999999999)"
        },
        description: %Schema{type: :string, maxLength: 140},
        external_id: %Schema{type: :string, maxLength: 100}
      },
      required: [:amount_cents, :key_type, :key],
      example: %{
        amount_cents: 10_000,
        key_type: "cpf",
        key: "123.456.789-09",
        external_id: "saque-7"
      }
    })
  end

  defmodule Payout do
    @moduledoc false
    OpenApiSpex.schema(%{
      title: "Payout",
      type: :object,
      properties: %{
        id: %Schema{type: :string, format: :uuid},
        object: %Schema{type: :string, enum: ["payout"]},
        mode: %Schema{type: :string, enum: ["live", "test"]},
        status: %Schema{
          type: :string,
          enum: ["created", "authorized", "processing", "completed", "failed", "returned"]
        },
        amount_cents: %Schema{type: :integer},
        fee_cents: %Schema{type: :integer, nullable: true},
        key_type: %Schema{type: :string},
        key: %Schema{type: :string},
        description: %Schema{type: :string, nullable: true},
        external_id: %Schema{type: :string, nullable: true},
        end_to_end_id: %Schema{type: :string, nullable: true},
        receiver: %Schema{type: :object, nullable: true},
        failure_code: %Schema{type: :string, nullable: true},
        failure_reason: %Schema{type: :string, nullable: true},
        completed_at: %Schema{type: :string, format: :"date-time", nullable: true},
        created_at: %Schema{type: :string, format: :"date-time", nullable: true}
      },
      required: [:id, :object, :mode, :status, :amount_cents, :key_type, :key]
    })
  end

  defmodule ChargeList do
    @moduledoc false
    OpenApiSpex.schema(%{
      title: "ChargeList",
      type: :object,
      properties: %{
        data: %Schema{type: :array, items: Web.Api.V1.Schemas.Charge},
        has_more: %Schema{type: :boolean},
        next_cursor: %Schema{type: :string, nullable: true}
      },
      required: [:data, :has_more]
    })
  end

  defmodule PayoutList do
    @moduledoc false
    OpenApiSpex.schema(%{
      title: "PayoutList",
      type: :object,
      properties: %{
        data: %Schema{type: :array, items: Web.Api.V1.Schemas.Payout},
        has_more: %Schema{type: :boolean},
        next_cursor: %Schema{type: :string, nullable: true}
      },
      required: [:data, :has_more]
    })
  end

  defmodule Error do
    @moduledoc false
    OpenApiSpex.schema(%{
      title: "Error",
      type: :object,
      properties: %{
        error: %Schema{
          type: :object,
          properties: %{
            code: %Schema{
              type: :string,
              enum: ["unauthorized", "forbidden", "not_found", "conflict", "validation_error"]
            },
            message: %Schema{type: :string},
            fields: %Schema{type: :object, additionalProperties: %Schema{type: :string}}
          },
          required: [:code, :message]
        }
      },
      required: [:error]
    })
  end
end
