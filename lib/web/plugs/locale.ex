defmodule Web.Plugs.Locale do
  @moduledoc """
  Define o idioma da requisição: escolha salva na sessão, senão o
  `Accept-Language`, senão pt-BR. Ajusta o Gettext (mensagens do backend) e
  expõe `:locale` no formato do front (`pt-BR`, `en`).
  """
  import Plug.Conn

  @supported %{"pt-BR" => "pt_BR", "en" => "en"}
  @default "pt-BR"

  @doc "Idiomas aceitos pelo painel."
  def supported, do: Map.keys(@supported)

  def init(opts), do: opts

  def call(conn, _opts) do
    locale = from_session(conn) || from_header(conn) || @default
    Gettext.put_locale(Web.Gettext, Map.fetch!(@supported, locale))

    conn
    |> assign(:locale, locale)
    |> assign(:html_lang, locale)
  end

  # API sem sessão: só o Accept-Language vale.
  defp from_session(%Plug.Conn{private: %{plug_session_fetch: :done}} = conn) do
    locale = get_session(conn, :locale)
    if Map.has_key?(@supported, locale), do: locale
  end

  defp from_session(_conn), do: nil

  defp from_header(conn) do
    conn
    |> get_req_header("accept-language")
    |> List.first("")
    |> String.split(",")
    |> Enum.map(&(&1 |> String.split(";") |> hd() |> String.trim()))
    |> Enum.find_value(&normalize/1)
  end

  defp normalize(tag) do
    case String.downcase(tag) do
      "pt" <> _ -> "pt-BR"
      "en" <> _ -> "en"
      _ -> nil
    end
  end
end
