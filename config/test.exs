import Config

config :gateway,
  token_signing_secret: "06McTc3fLKyQ/zFJhC9D9vJ1L2ujfRXm",
  allow_http_webhooks: true,
  allow_private_webhook_targets: true

config :bcrypt_elixir, log_rounds: 1
config :gateway, Oban, testing: :manual
config :gateway, Core.Mailer, adapter: Swoosh.Adapters.Test

# Chamadas HTTP aos provedores e aos endpoints dos clientes são atendidas por stubs (Req.Test)
config :gateway, Core.Providers.BrasilCash,
  req_options: [plug: {Req.Test, Core.Providers.BrasilCash}]

config :gateway, Core.Webhooks.Delivery, req_options: [plug: {Req.Test, Core.Webhooks.Delivery}]

config :gateway, Core.Vault,
  ciphers: [
    default:
      {Cloak.Ciphers.AES.GCM,
       tag: "AES.GCM.V1",
       key: Base.decode64!("1nCmIMwh8lXxrLCxyP47HgCRrANDKMqaWVASM/RU6GU="),
       iv_length: 12}
  ]

config :ash,
  policies: [show_policy_breakdowns?: true],
  keyset_signing_secret: "PVtkvfhW483iCoeB8w2UAcY6MjdbT2ocLsSKxbXR6jw",
  disable_async?: true

# Configure your database
#
# The MIX_TEST_PARTITION environment variable can be used
# to provide built-in test partitioning in CI environment.
# Run `mix help test` for more information.
config :gateway, Core.Repo,
  username: System.get_env("DB_USER", "postgres"),
  password: System.get_env("DB_PASSWORD", "postgres"),
  hostname: System.get_env("DB_HOST", "localhost"),
  port: String.to_integer(System.get_env("DB_PORT", "5442")),
  database: "gateway_test#{System.get_env("MIX_TEST_PARTITION")}",
  pool: Ecto.Adapters.SQL.Sandbox,
  pool_size: System.schedulers_online() * 2

# We don't run a server during test. If one is required,
# you can enable the server option below.
config :gateway, Web.Endpoint,
  http: [ip: {127, 0, 0, 1}, port: 4002],
  secret_key_base: "PEHAwrAC9hZuT+pdMLjPMyUFC8whaJucG1SoH6ilqJuj6GHTB1+3Hz6c+Jt0KbwO",
  server: false

# Print only warnings and errors during test
config :logger, level: :warning

# Initialize plugs at runtime for faster test compilation
config :phoenix, :plug_init_mode, :runtime

# Sort query params output of verified routes for robust url comparisons
config :phoenix,
  sort_verified_routes_query_params: true
