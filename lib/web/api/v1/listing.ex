defmodule Web.Api.V1.Listing do
  @moduledoc """
  Listagens da API v1: mais recentes primeiro, paginação por cursor
  (`limit` 1..100, padrão 20; `cursor` = `next_cursor` da página anterior) e
  filtros simples.
  """
  require Ash.Query

  import Phoenix.Controller, only: [json: 2]

  alias Web.Api.V1.Errors

  @default_limit 20
  @max_limit 100

  @doc """
  Responde `{data, has_more, next_cursor}`. `statuses` são os valores aceitos
  no filtro `status`.
  """
  def respond(conn, resource, params, statuses) do
    with {:ok, query} <- filters(resource, params, statuses),
         {:ok, page} <-
           Ash.read(query, actor: conn.assigns.api_key, page: page_opts(params)) do
      json(conn, %{
        data: Enum.map(page.results, &Core.Payments.Public.data/1),
        has_more: page.more?,
        next_cursor: if(page.more?, do: List.last(page.results).__metadata__.keyset)
      })
    else
      {:error, {field, message}} ->
        Errors.render(conn, :validation_error, nil, %{field => message})

      {:error, error} ->
        Errors.from_ash(conn, error)
    end
  end

  defp filters(resource, params, statuses) do
    query = Ash.Query.sort(resource, inserted_at: :desc, id: :desc)

    with {:ok, query} <- status_filter(query, params["status"], statuses) do
      case params["external_id"] do
        nil -> {:ok, query}
        external_id -> {:ok, Ash.Query.filter(query, external_id == ^external_id)}
      end
    end
  end

  defp status_filter(query, nil, _statuses), do: {:ok, query}

  defp status_filter(query, status, statuses) do
    if status in Enum.map(statuses, &to_string/1) do
      status = String.to_existing_atom(status)
      {:ok, Ash.Query.filter(query, status == ^status)}
    else
      {:error, {"status", Web.ErrorTranslator.translate("is invalid")}}
    end
  end

  defp page_opts(params) do
    limit =
      case Integer.parse(to_string(params["limit"] || @default_limit)) do
        {n, ""} -> n |> max(1) |> min(@max_limit)
        _ -> @default_limit
      end

    case params["cursor"] do
      cursor when is_binary(cursor) and cursor != "" -> [limit: limit, after: cursor]
      _ -> [limit: limit]
    end
  end
end
