defmodule Web.Plugs.InertiaShared do
  @moduledoc """
  Props compartilhadas por todas as páginas: usuário logado, escopo e
  permissões (o front esconde o que o usuário não pode fazer; o backend
  continua barrando) e idioma.
  """
  import Inertia.Controller

  def init(opts), do: opts

  def call(conn, _opts) do
    user = conn.assigns[:current_user]

    conn
    |> assign_shared_prop(:auth, auth(user))
    |> assign_shared_prop(:locale, conn.assigns[:locale])
  end

  defp auth(nil), do: %{user: nil, permissions: [], scope: nil}

  defp auth(user) do
    %{
      user: %{
        id: user.id,
        name: user.name,
        email: to_string(user.email),
        role: %{id: user.role.id, key: user.role.key, name: user.role.name}
      },
      permissions: Core.Authz.permissions(user),
      scope: Core.Authz.scope(user)
    }
  end
end
