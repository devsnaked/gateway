# Dados conhecidos para os testes E2E (e2e/). Apaga TUDO antes de semear, por
# isso só roda em banco cujo nome termina em `_e2e`. Depois de semear, liga o
# servidor HTTP (o Playwright só começa quando /api/health responde):
#
#     DB_NAME=gateway_e2e PORT=4020 mix run --no-halt priv/repo/e2e_seeds.exs
#
# Usuários (senha "senha-e2e-123"):
#   admin@e2e.local     Administrador da plataforma
#   operador@e2e.local  Operador da plataforma (só leitura)
#   cliente@e2e.local   Leitura do cliente "Loja E2E"
database = Core.Repo.config()[:database]

unless String.ends_with?(database, "_e2e") do
  raise "e2e_seeds só roda em banco *_e2e (atual: #{database})"
end

tables =
  Core.Repo.query!("""
  select tablename from pg_tables
  where schemaname = 'public' and tablename not in ('schema_migrations')
  """).rows
  |> List.flatten()
  |> Enum.map_join(", ", &~s("#{&1}"))

Core.Repo.query!("truncate #{tables} restart identity cascade")

roles = Core.Accounts.Seeds.run()
password = "senha-e2e-123"

merchant =
  Core.Merchants.create_merchant!(
    %{name: "Loja E2E", document: "11222333000181", email: "loja@e2e.local"},
    authorize?: false
  )

for {name, email, role, merchant_id} <- [
      {"Admin E2E", "admin@e2e.local", "platform_admin", nil},
      {"Operador E2E", "operador@e2e.local", "platform_operator", nil},
      {"Cliente E2E", "cliente@e2e.local", "merchant_viewer", merchant.id}
    ] do
  Core.Accounts.create_user!(
    %{name: name, email: email, password: password, role_id: roles[role].id, merchant_id: merchant_id},
    authorize?: false
  )
end

IO.puts("e2e: dados semeados em #{database}")

endpoint_config = Application.fetch_env!(:gateway, Web.Endpoint)
Application.put_env(:gateway, Web.Endpoint, Keyword.put(endpoint_config, :server, true))
:ok = Supervisor.terminate_child(Core.Supervisor, Web.Endpoint)
{:ok, _} = Supervisor.restart_child(Core.Supervisor, Web.Endpoint)
IO.puts("e2e: servidor em http://localhost:#{System.get_env("PORT")}")
