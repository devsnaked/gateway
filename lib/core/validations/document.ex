defmodule Core.Validations.Document do
  @moduledoc "O atributo (já normalizado) é um CPF ou CNPJ válido."
  use Ash.Resource.Validation

  @impl true
  def init(opts), do: {:ok, Keyword.put_new(opts, :attribute, :document)}

  @impl true
  def validate(changeset, opts, _context) do
    attribute = opts[:attribute]

    case Ash.Changeset.get_attribute(changeset, attribute) do
      nil ->
        :ok

      value ->
        if Core.Documents.kind(value),
          do: :ok,
          else: {:error, field: attribute, message: "must be a valid CPF or CNPJ"}
    end
  end
end
