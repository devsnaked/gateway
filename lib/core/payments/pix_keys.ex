defmodule Core.Payments.PixKeys do
  @moduledoc """
  Chaves Pix por tipo, nos formatos que os provedores aceitam:
  CPF/CNPJ só dígitos, e-mail até 77 caracteres, telefone `+55` + DDD +
  número, EVP (UUID).
  """

  @types [:cpf, :cnpj, :email, :phone, :evp]

  def types, do: @types

  @doc "Normaliza a chave conforme o tipo (CPF/CNPJ sem pontuação, e-mail minúsculo)."
  @spec normalize(atom(), String.t()) :: String.t()
  def normalize(type, key) when type in [:cpf, :cnpj], do: Core.Documents.normalize(key)
  def normalize(:email, key), do: key |> String.trim() |> String.downcase()
  def normalize(:phone, key), do: String.replace(key, ~r/[^\d+]/, "")
  def normalize(:evp, key), do: key |> String.trim() |> String.downcase()

  @spec valid?(atom(), String.t()) :: boolean()
  def valid?(:cpf, key), do: Core.Documents.valid_cpf?(key)
  def valid?(:cnpj, key), do: Core.Documents.valid_cnpj?(key)
  def valid?(:email, key), do: byte_size(key) <= 77 and key =~ ~r/^[^@\s]+@[^@\s]+\.[^@\s]+$/
  def valid?(:phone, key), do: key =~ ~r/^\+55\d{2}9\d{8}$/
  def valid?(:evp, key), do: match?({:ok, _}, Ecto.UUID.cast(key))
  def valid?(_, _), do: false
end
