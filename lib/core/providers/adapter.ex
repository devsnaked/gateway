defmodule Core.Providers.Adapter do
  @moduledoc """
  Contrato de um provedor de pagamentos. Cada provedor (BrasilCash, ...) é um
  módulo que implementa este behaviour; o resto do gateway só fala com ele.

  Para adicionar um provedor: implemente o behaviour e registre o módulo em
  `Core.Providers.Adapters`.

  ## Convenções

    * valores sempre em centavos (inteiros);
    * `config` vem do `Core.Providers.Provider` (ambiente e campos já
      decifrados), nunca de variáveis globais;
    * falhas retornam `{:error, %Core.Providers.Error{}}`, com `retryable?`
      indicando se vale tentar de novo (rede, 5xx, 429).
  """

  alias Core.Providers.{Error, Event}

  @type environment :: :sandbox | :production
  @typedoc """
  Configuração de uma conta no provedor. `credentials` traz todos os campos de
  `c:fields/0` já decifrados (os de `secret?: false` podem ser exibidos na tela).
  """
  @type config :: %{
          required(:provider_id) => String.t(),
          required(:environment) => environment(),
          required(:credentials) => %{optional(String.t()) => String.t()}
        }

  @type method :: :pix_in | :pix_out

  @type field :: %{key: String.t(), secret?: boolean(), required?: boolean()}

  @type payer :: %{
          optional(:name) => String.t(),
          optional(:document) => String.t(),
          optional(:email) => String.t()
        }

  @type charge_params :: %{
          required(:txid) => String.t(),
          required(:amount_cents) => pos_integer(),
          required(:expires_in_seconds) => pos_integer(),
          optional(:description) => String.t() | nil,
          optional(:payer) => payer() | nil
        }

  @type charge_status :: :pending | :paid | :cancelled
  @type charge_result :: %{
          provider_ref: String.t(),
          status: charge_status(),
          pix_copy_paste: String.t() | nil,
          expires_at: DateTime.t() | nil,
          raw: map()
        }

  @type pix_key_type :: :cpf | :cnpj | :email | :phone | :evp
  @type payout_params :: %{
          required(:amount_cents) => pos_integer(),
          required(:key_type) => pix_key_type(),
          required(:key) => String.t(),
          required(:external_id) => String.t(),
          required(:idempotency_key) => String.t(),
          optional(:description) => String.t() | nil
        }

  @type payout_status :: :pending | :authorized | :processing | :completed | :failed | :cancelled
  @type payout_result :: %{
          provider_ref: String.t(),
          status: payout_status(),
          fee_cents: non_neg_integer() | nil,
          end_to_end_id: String.t() | nil,
          receiver: map() | nil,
          error_code: String.t() | nil,
          error_message: String.t() | nil,
          raw: map()
        }

  @type balance :: %{available_cents: integer(), blocked_cents: integer()}

  @doc "Métodos de pagamento que o provedor suporta."
  @callback methods() :: [method()]

  @doc "Campos de configuração da conta; `secret?` não volta para a tela depois de salvo."
  @callback fields() :: [field()]

  @doc "Cria uma cobrança Pix (QR dinâmico) identificada pelo `txid` do gateway."
  @callback create_charge(config(), charge_params()) ::
              {:ok, charge_result()} | {:error, Error.t()}

  @callback get_charge(config(), provider_ref :: String.t()) ::
              {:ok, charge_result()} | {:error, Error.t()}

  @doc "Cria a intenção de pagamento Pix por chave (não move dinheiro ainda)."
  @callback create_payout(config(), payout_params()) ::
              {:ok, payout_result()} | {:error, Error.t()}

  @doc "Confirma a intenção: a partir daqui o dinheiro sai (resultado final por webhook/consulta)."
  @callback confirm_payout(config(), provider_ref :: String.t()) ::
              {:ok, payout_result()} | {:error, Error.t()}

  @callback cancel_payout(config(), provider_ref :: String.t()) :: :ok | {:error, Error.t()}

  @callback get_payout(config(), provider_ref :: String.t()) ::
              {:ok, payout_result()} | {:error, Error.t()}

  @callback balance(config()) :: {:ok, balance()} | {:error, Error.t()}

  @doc "Confere a autenticidade de um webhook recebido (headers em minúsculas)."
  @callback verify_webhook(config(), headers :: %{String.t() => String.t()}, raw_body :: binary()) ::
              :ok | {:error, :invalid_signature}

  @doc "Converte o payload do provedor em eventos normalizados."
  @callback parse_webhook(config(), payload :: map()) :: {:ok, [Event.t()]} | {:error, term()}
end
