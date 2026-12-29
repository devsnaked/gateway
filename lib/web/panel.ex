defmodule Web.Panel do
  @moduledoc """
  Helpers comuns dos controllers do painel (Inertia).

  Padrões:

    * listas e dados caros vão como deferred props (`Inertia.Controller.inertia_defer/1`)
      e o front mostra Skeleton enquanto chegam;
    * listas paginadas por cursor com `page/4` → `%{data, has_more, next_cursor}`;
    * erros de formulário com `form_error/3` (traduzidos) e volta para a página;
    * filtro de cliente (`merchant_id`) só vale para usuários da plataforma —
      usuários de cliente já são restritos pelas policies.
  """
  import Inertia.Controller
  import Phoenix.Controller, only: [redirect: 2]

  require Ash.Query

  @default_limit 20

  @doc """
  Lê uma página da query com o usuário como ator, mais recentes primeiro.
  `serialize` recebe os registros da página (de uma vez, para carregar
  relações sem N+1) e devolve a lista no formato do front.
  """
  @spec page(Ash.Query.t() | module(), map(), term(), ([struct()] -> [map()])) :: map()
  def page(query, params, actor, serialize) do
    opts =
      case params["cursor"] do
        cursor when is_binary(cursor) and cursor != "" -> [limit: @default_limit, after: cursor]
        _ -> [limit: @default_limit]
      end

    page =
      query
      |> Ash.Query.sort(inserted_at: :desc, id: :desc)
      |> Ash.read!(actor: actor, page: opts)

    %{
      data: serialize.(page.results),
      has_more: page.more?,
      next_cursor: if(page.more?, do: List.last(page.results).__metadata__.keyset)
    }
  end

  @doc "Aplica o filtro `merchant_id` da URL quando o ator é da plataforma."
  @spec merchant_filter(Ash.Query.t() | module(), map(), term()) :: Ash.Query.t()
  def merchant_filter(query, params, actor) do
    query = Ash.Query.new(query)

    with :platform <- Core.Authz.scope(actor),
         id when is_binary(id) <- params["merchant_id"],
         {:ok, id} <- Ecto.UUID.cast(id) do
      Ash.Query.filter(query, merchant_id == ^id)
    else
      _ -> query
    end
  end

  @doc "Filtro por valor exato de status, aceitando só os valores conhecidos."
  @spec status_filter(Ash.Query.t(), map(), [atom()]) :: Ash.Query.t()
  def status_filter(query, params, statuses) do
    case Enum.find(statuses, &(to_string(&1) == params["status"])) do
      nil -> query
      status -> Ash.Query.filter(query, status == ^status)
    end
  end

  @doc "Clientes para filtros e selects (só para a plataforma; cliente vê só o próprio)."
  @spec merchant_options(term()) :: [map()]
  def merchant_options(actor) do
    Core.Merchants.Merchant
    |> Ash.Query.sort(name: :asc)
    |> Ash.read!(actor: actor)
    |> Enum.map(&%{id: &1.id, name: &1.name})
  end

  @doc "Devolve os erros do Ash ao formulário (traduzidos) e volta para `to`."
  @spec form_error(Plug.Conn.t(), term(), String.t()) :: Plug.Conn.t()
  def form_error(conn, error, to) do
    conn
    |> assign_errors(Web.ErrorTranslator.to_map(error))
    |> redirect(to: to)
  end

  @doc "Página de 404 do painel."
  @spec not_found(Plug.Conn.t()) :: Plug.Conn.t()
  def not_found(conn) do
    conn
    |> Plug.Conn.put_status(:not_found)
    |> render_inertia("Error", %{status: 404})
  end
end
