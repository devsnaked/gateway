defmodule Web.Api.V1.Errors do
  @moduledoc """
  Erros da API v1, sempre no formato:

      {"error": {"code": "validation_error", "message": "...", "fields": {"amount_cents": "..."}}}

  Mensagens traduzidas pelo Gettext conforme o `Accept-Language`.
  """
  use Gettext, backend: Web.Gettext

  import Plug.Conn
  import Phoenix.Controller, only: [json: 2]

  @statuses %{
    unauthorized: 401,
    forbidden: 403,
    not_found: 404,
    conflict: 409,
    validation_error: 422
  }

  @spec render(Plug.Conn.t(), atom(), String.t() | nil, map()) :: Plug.Conn.t()
  def render(conn, code, message \\ nil, fields \\ %{}) do
    body = %{code: code, message: message || default_message(code)}
    body = if fields == %{}, do: body, else: Map.put(body, :fields, fields)

    conn
    |> put_status(Map.fetch!(@statuses, code))
    |> json(%{error: body})
  end

  @doc "Traduz um erro do Ash para a resposta da API."
  @spec from_ash(Plug.Conn.t(), term()) :: Plug.Conn.t()
  def from_ash(conn, error) do
    case Ash.Error.to_error_class(error) do
      %Ash.Error.Forbidden{} ->
        render(conn, :forbidden)

      %Ash.Error.Invalid{errors: errors} = invalid ->
        cond do
          Enum.any?(errors, &match?(%Ash.Error.Query.NotFound{}, &1)) ->
            render(conn, :not_found)

          Enum.any?(errors, &conflict?/1) ->
            render(conn, :conflict, nil, Web.ErrorTranslator.to_map(invalid))

          true ->
            fields = Web.ErrorTranslator.to_map(invalid)
            render(conn, :validation_error, fields["base"], Map.delete(fields, "base"))
        end

      _ ->
        raise error
    end
  end

  defp conflict?(%Ash.Error.Changes.InvalidAttribute{field: :external_id}), do: true
  defp conflict?(_), do: false

  defp default_message(:unauthorized), do: gettext("Missing or invalid API key")

  defp default_message(:forbidden),
    do: gettext("This API key does not have permission for this operation")

  defp default_message(:not_found), do: gettext("Resource not found")
  defp default_message(:conflict), do: gettext("Conflicts with an existing operation")
  defp default_message(:validation_error), do: gettext("Invalid request")
end
