defmodule Web.Layouts do
  @moduledoc "Layout raiz das páginas Inertia (o resto da UI é React)."
  use Web, :html

  def root(assigns) do
    ~H"""
    <!DOCTYPE html>
    <html lang={assigns[:html_lang] || "pt-BR"}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="csrf-token" content={get_csrf_token()} />
        <.inertia_title>{assigns[:page_title] || "Zorvion"}</.inertia_title>
        <.inertia_head content={@inertia_head} />
        <script>
          (() => {
            const theme = localStorage.getItem("theme");
            const dark = theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
            document.documentElement.classList.toggle("dark", dark);
          })();
        </script>
        <link rel="stylesheet" href={~p"/assets/css/app.css"} />
        <script defer type="module" src={~p"/assets/js/app.js"}>
        </script>
      </head>
      <body>
        {@inner_content}
      </body>
    </html>
    """
  end
end
