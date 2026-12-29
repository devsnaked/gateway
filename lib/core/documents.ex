defmodule Core.Documents do
  @moduledoc "CPF e CNPJ: normalização (só dígitos) e dígitos verificadores."

  @doc "Remove pontuação."
  @spec normalize(String.t() | nil) :: String.t() | nil
  def normalize(nil), do: nil
  def normalize(value), do: String.replace(value, ~r/\D/, "")

  @doc "Tipo do documento já normalizado, ou `nil` se inválido."
  @spec kind(String.t() | nil) :: :cpf | :cnpj | nil
  def kind(doc) when is_binary(doc) do
    cond do
      valid_cpf?(doc) -> :cpf
      valid_cnpj?(doc) -> :cnpj
      true -> nil
    end
  end

  def kind(_), do: nil

  def valid_cpf?(<<_::binary-size(11)>> = cpf) do
    digits = digits(cpf)

    not repeated?(digits) and
      check_digit(Enum.take(digits, 9), Enum.to_list(10..2//-1)) == Enum.at(digits, 9) and
      check_digit(Enum.take(digits, 10), Enum.to_list(11..2//-1)) == Enum.at(digits, 10)
  end

  def valid_cpf?(_), do: false

  def valid_cnpj?(<<_::binary-size(14)>> = cnpj) do
    digits = digits(cnpj)

    not repeated?(digits) and
      check_digit(Enum.take(digits, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) ==
        Enum.at(digits, 12) and
      check_digit(Enum.take(digits, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) ==
        Enum.at(digits, 13)
  end

  def valid_cnpj?(_), do: false

  defp digits(doc) do
    if doc =~ ~r/^\d+$/, do: doc |> String.graphemes() |> Enum.map(&String.to_integer/1), else: []
  end

  defp repeated?([]), do: true
  defp repeated?([first | _] = digits), do: Enum.all?(digits, &(&1 == first))

  defp check_digit(digits, weights) do
    rest =
      digits |> Enum.zip(weights) |> Enum.map(fn {d, w} -> d * w end) |> Enum.sum() |> rem(11)

    if rest < 2, do: 0, else: 11 - rest
  end
end
