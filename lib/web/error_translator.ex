defmodule Web.ErrorTranslator do
  @moduledoc """
  Converte erros do Ash em `%{"campo" => "mensagem"}` traduzida pelo Gettext
  (domínio `errors`), no formato que os formulários Inertia esperam.
  Campos aninhados viram `pai.campo`; erros sem campo vão em `base`.
  """
  use Gettext, backend: Web.Gettext

  @spec to_map(term()) :: %{String.t() => String.t()}
  def to_map(error) do
    error
    |> Ash.Error.to_error_class()
    |> Map.get(:errors, [])
    |> Enum.flat_map(&form_errors/1)
    |> Enum.reverse()
    |> Map.new()
  end

  @doc "Traduz uma mensagem com interpolação (`%{var}`)."
  def translate(message, vars \\ []) do
    {count, vars} = Keyword.pop(Enum.to_list(vars), :count)

    if count do
      Gettext.dngettext(Web.Gettext, "errors", message, message, count, vars)
    else
      Gettext.dgettext(Web.Gettext, "errors", message, vars)
    end
  end

  defp form_errors(error) do
    if AshPhoenix.FormData.Error.impl_for(error) do
      error
      |> AshPhoenix.FormData.Error.to_form_error()
      |> List.wrap()
      |> Enum.map(fn {field, message, vars} -> {key(error, field), translate(message, vars)} end)
    else
      [{"base", translate("unexpected error")}]
    end
  end

  defp key(error, field) do
    (List.wrap(Map.get(error, :path)) ++ [field])
    |> Enum.map_join(".", &to_string/1)
  end
end
