defmodule Core.Release do
  @moduledoc """
  Used for executing DB release tasks when run in production without Mix
  installed.
  """
  @app :gateway

  @doc """
  Cria o banco se ainda não existir, roda as migrações e garante os dados
  obrigatórios (papéis de sistema; admin inicial via ADMIN_EMAIL/ADMIN_PASSWORD).
  """
  def setup do
    load_app()

    for repo <- repos() do
      case repo.__adapter__().storage_up(repo.config()) do
        :ok -> :ok
        {:error, :already_up} -> :ok
        {:error, reason} -> raise "não foi possível criar o banco: #{inspect(reason)}"
      end
    end

    migrate()

    {:ok, _, _} = Ecto.Migrator.with_repo(Core.Repo, fn _repo -> Core.Accounts.Seeds.run() end)
    :ok
  end

  def migrate do
    load_app()

    for repo <- repos() do
      {:ok, _, _} = Ecto.Migrator.with_repo(repo, &Ecto.Migrator.run(&1, :up, all: true))
    end
  end

  def rollback(repo, version) do
    load_app()
    {:ok, _, _} = Ecto.Migrator.with_repo(repo, &Ecto.Migrator.run(&1, :down, to: version))
  end

  defp repos do
    Application.fetch_env!(@app, :ecto_repos)
  end

  defp load_app do
    # Many platforms require SSL when connecting to the database
    Application.ensure_all_started(:ssl)
    Application.ensure_loaded(@app)
  end
end
