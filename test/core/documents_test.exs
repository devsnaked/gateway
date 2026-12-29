defmodule Core.DocumentsTest do
  use ExUnit.Case, async: true

  alias Core.Documents

  test "normaliza pontuação" do
    assert Documents.normalize("123.456.789-09") == "12345678909"
    assert Documents.normalize("11.222.333/0001-81") == "11222333000181"
  end

  test "reconhece CPF e CNPJ válidos" do
    assert Documents.kind("12345678909") == :cpf
    assert Documents.kind("11222333000181") == :cnpj
  end

  test "recusa dígito verificador errado, sequência repetida e tamanho errado" do
    for doc <- [
          "12345678900",
          "11111111111",
          "11222333000182",
          "00000000000000",
          "123",
          "abc",
          nil
        ] do
      assert Documents.kind(doc) == nil
    end
  end
end
