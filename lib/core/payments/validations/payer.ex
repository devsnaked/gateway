defmodule Core.Payments.Validations.Payer do
  @moduledoc """
  Pagador opcional da cobrança: quando informado, precisa de nome e CPF/CNPJ
  válido (e-mail opcional). Normaliza o documento.
  """
  use Ash.Resource.Validation

  @impl true
  def validate(changeset, _opts, _context) do
    case Ash.Changeset.get_attribute(changeset, :payer) do
      nil ->
        :ok

      %{} = payer ->
        name = payer["name"] || payer[:name]
        document = Core.Documents.normalize(payer["document"] || payer[:document])

        cond do
          not is_binary(name) or String.trim(name) == "" ->
            {:error, field: :payer, message: "payer name is required"}

          is_nil(Core.Documents.kind(document)) ->
            {:error, field: :payer, message: "payer document must be a valid CPF or CNPJ"}

          true ->
            :ok
        end

      _ ->
        {:error, field: :payer, message: "is invalid"}
    end
  end
end
