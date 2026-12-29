defmodule Web.LocaleController do
  use Web, :controller

  @doc "Salva o idioma escolhido na sessão e volta para a página anterior."
  def update(conn, %{"locale" => locale}) do
    if locale in Web.Plugs.Locale.supported() do
      conn
      |> put_session(:locale, locale)
      |> redirect(to: back_path(conn))
    else
      conn |> put_status(:unprocessable_entity) |> json(%{error: "unsupported locale"})
    end
  end

  defp back_path(conn) do
    with [referer | _] <- get_req_header(conn, "referer"),
         %URI{path: path, query: query} when is_binary(path) <- URI.parse(referer) do
      if query, do: path <> "?" <> query, else: path
    else
      _ -> ~p"/dashboard"
    end
  end
end
