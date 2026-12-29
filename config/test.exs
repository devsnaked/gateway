import Config

config :ash,
  policies: [show_policy_breakdowns?: true],
  keyset_signing_secret: "PVtkvfhW483iCoeB8w2UAcY6MjdbT2ocLsSKxbXR6jw",
  disable_async?: true

# Configure your database
#
# The MIX_TEST_PARTITION environment variable can be used
# to provide built-in test partitioning in CI environment.
# Run `mix help test` for more information.
config :gateway, Gateway.Repo,
  username: "postgres",
  password: "postgres",
  hostname: "localhost",
  database: "gateway_test#{System.get_env("MIX_TEST_PARTITION")}",
  pool: Ecto.Adapters.SQL.Sandbox,
  pool_size: System.schedulers_online() * 2

# We don't run a server during test. If one is required,
# you can enable the server option below.
config :gateway, GatewayWeb.Endpoint,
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
