defmodule Web.ProviderController do
  use Web, :controller

  alias Core.Providers.Provider
  alias Web.Panel
  alias Web.Serializers.Providers, as: Serializer

  plug Web.Plugs.RequirePermission, "providers.read"
  plug Web.Plugs.RequirePermission, "providers.manage" when action in [:create, :update, :check]

  # Resultado do último "Testar conexão", lido (e apagado) no próximo show.
  @check_key :provider_check

  def index(conn, params) do
    actor = conn.assigns.current_user

    conn
    |> assign_prop(:filters, Map.take(params, ~w(q)))
    |> assign_prop(:kinds, Serializer.kinds())
    |> assign_prop(
      :providers,
      inertia_defer(fn ->
        Provider
        |> Panel.search_filter(params, [:name])
        |> Ash.Query.sort(name: :asc)
        |> Ash.read!(actor: actor)
        |> Serializer.records()
      end)
    )
    |> render_inertia("Providers/Index")
  end

  def show(conn, %{"id" => id}) do
    with {:ok, provider} <- fetch(conn, id) do
      {check_result, conn} = pop_check_result(conn, provider.id)

      conn
      |> assign_prop(:id, provider.id)
      |> assign_prop(:check_result, check_result)
      |> assign_prop(:provider, inertia_defer(fn -> Serializer.record(provider) end))
      |> render_inertia("Providers/Show")
    else
      _ -> Panel.not_found(conn)
    end
  end

  def create(conn, params) do
    attrs = Map.take(params, ~w(name kind environment active credentials))

    case Core.Providers.create_provider(attrs, actor: conn.assigns.current_user) do
      {:ok, _provider} -> redirect(conn, to: ~p"/providers")
      {:error, error} -> Panel.form_error(conn, error, ~p"/providers")
    end
  end

  def update(conn, %{"id" => id} = params) do
    with {:ok, provider} <- fetch(conn, id) do
      # Credenciais em branco mantêm o valor salvo (Core.Providers.Changes.MergeCredentials).
      attrs = Map.take(params, ~w(name active credentials))

      case Core.Providers.update_provider(provider, attrs, actor: conn.assigns.current_user) do
        {:ok, _provider} -> redirect(conn, to: ~p"/providers/#{provider.id}")
        {:error, error} -> Panel.form_error(conn, error, ~p"/providers/#{provider.id}")
      end
    else
      _ -> Panel.not_found(conn)
    end
  end

  def check(conn, %{"id" => id}) do
    with {:ok, provider} <- fetch(conn, id) do
      result =
        case Core.Providers.check_connection(provider, conn.assigns.current_user) do
          {:ok, balance} ->
            %{
              ok: true,
              available_cents: balance.available_cents,
              blocked_cents: balance.blocked_cents
            }

          {:error, error} ->
            %{ok: false, error: error_message(error)}
        end

      conn
      |> put_session(@check_key, Map.put(result, :provider_id, provider.id))
      |> redirect(to: ~p"/providers/#{provider.id}")
    else
      _ -> Panel.not_found(conn)
    end
  end

  defp fetch(conn, id) do
    with {:ok, id} <- Ecto.UUID.cast(id) do
      Core.Providers.get_provider(id, actor: conn.assigns.current_user)
    end
  end

  # Só vale para o provedor da página; sai da sessão ao ser lido.
  defp pop_check_result(conn, provider_id) do
    case get_session(conn, @check_key) do
      nil ->
        {nil, conn}

      %{provider_id: ^provider_id} = result ->
        {Map.delete(result, :provider_id), delete_session(conn, @check_key)}

      _other ->
        {nil, delete_session(conn, @check_key)}
    end
  end

  defp error_message(error) when is_exception(error), do: Exception.message(error)
  defp error_message(error), do: inspect(error)
end
