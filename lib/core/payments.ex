defmodule Core.Payments do
  @moduledoc """
  Cobranças (cash-in) e pagamentos (cash-out).

  Use `create_charge/2` e `create_payout/2` (não as actions direto): elas
  aplicam a idempotência por `external_id`. Repetir a mesma operação devolve
  a existente; repetir o `external_id` com dados diferentes é conflito.
  """
  use Ash.Domain,
    otp_app: :gateway

  require Ash.Query

  alias Core.Payments.{Charge, Payout}

  resources do
    resource Core.Payments.Charge do
      define :list_charges, action: :read
      define :get_charge, action: :read, get_by: [:id]
    end

    resource Core.Payments.Payout do
      define :list_payouts, action: :read
      define :get_payout, action: :read, get_by: [:id]
    end
  end

  @charge_identity ~w(amount_cents)a
  @payout_identity ~w(amount_cents key_type key)a

  @doc "Cria (ou devolve, se repetida) uma cobrança."
  @spec create_charge(map(), keyword()) :: {:ok, Charge.t()} | {:error, term()}
  def create_charge(params, opts), do: idempotent_create(Charge, params, @charge_identity, opts)

  @doc "Cria (ou devolve, se repetido) um pagamento."
  @spec create_payout(map(), keyword()) :: {:ok, Payout.t()} | {:error, term()}
  def create_payout(params, opts), do: idempotent_create(Payout, params, @payout_identity, opts)

  defp idempotent_create(resource, params, identity_fields, opts) do
    params = Map.new(params, fn {k, v} -> {to_atom(k), v} end)

    case existing(resource, params[:external_id], opts) do
      nil ->
        resource
        |> Ash.Changeset.for_create(:create, params, opts)
        |> Ash.create()
        |> handle_race(resource, params, identity_fields, opts)

      record ->
        same_request(record, params, identity_fields)
    end
  end

  # Busca pelo external_id com o mesmo ator: um cliente nunca acha o de outro.
  defp existing(_resource, nil, _opts), do: nil

  defp existing(resource, external_id, opts) do
    resource
    |> Ash.Query.filter(external_id == ^external_id)
    |> Ash.read_one!(Keyword.take(opts, [:actor, :authorize?]))
  end

  # Duas requisições simultâneas com o mesmo external_id: a segunda perde no
  # índice único e devolve a primeira.
  defp handle_race({:ok, record}, _resource, _params, _fields, _opts), do: {:ok, record}

  defp handle_race({:error, error} = result, resource, params, fields, opts) do
    if params[:external_id] && unique_external_id_error?(error) do
      case existing(resource, params[:external_id], opts) do
        nil -> result
        record -> same_request(record, params, fields)
      end
    else
      result
    end
  end

  defp unique_external_id_error?(error) do
    error
    |> Ash.Error.to_error_class()
    |> Map.get(:errors, [])
    |> Enum.any?(&match?(%Ash.Error.Changes.InvalidAttribute{field: :external_id}, &1))
  end

  defp same_request(record, params, fields) do
    divergent? =
      Enum.any?(fields, fn field ->
        Map.has_key?(params, field) and normalize(field, params) != Map.get(record, field)
      end)

    if divergent? do
      {:error,
       Ash.Error.Changes.InvalidAttribute.exception(
         field: :external_id,
         message: "already used for a different operation"
       )}
    else
      {:ok, record}
    end
  end

  defp normalize(:key, params) do
    type = params[:key_type] && to_atom(params[:key_type])
    if type, do: Core.Payments.PixKeys.normalize(type, params[:key]), else: params[:key]
  end

  defp normalize(:key_type, params), do: to_atom(params[:key_type])
  defp normalize(field, params), do: params[field]

  defp to_atom(value) when is_atom(value), do: value
  defp to_atom(value) when is_binary(value), do: String.to_existing_atom(value)
end
