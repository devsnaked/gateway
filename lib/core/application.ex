defmodule Core.Application do
  # See https://elixir.hexdocs.pm/Application.html
  # for more information on OTP Applications
  @moduledoc false

  use Application

  @impl true
  def start(_type, _args) do
    children = [
      Web.Telemetry,
      Core.Repo,
      Core.Vault,
      Core.Providers.BrasilCash.TokenCache,
      {Oban,
       AshOban.config(
         Application.fetch_env!(:gateway, :ash_domains),
         Application.fetch_env!(:gateway, Oban)
       )},
      # Start a worker by calling: Core.Worker.start_link(arg)
      # {Core.Worker, arg},
      # Start to serve requests, typically the last entry
      {DNSCluster, query: Application.get_env(:gateway, :dns_cluster_query) || :ignore},
      {Phoenix.PubSub, name: Core.PubSub},
      Web.Endpoint,
      {AshAuthentication.Supervisor, [otp_app: :gateway]}
    ]

    # See https://elixir.hexdocs.pm/Supervisor.html
    # for other strategies and supported options
    opts = [strategy: :one_for_one, name: Core.Supervisor]
    Supervisor.start_link(children, opts)
  end

  # Tell Phoenix to update the endpoint configuration
  # whenever the application is updated.
  @impl true
  def config_change(changed, _new, removed) do
    Web.Endpoint.config_change(changed, removed)
    :ok
  end
end
