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
#   reset@e2e.local     Operador usado só no E2E de recuperação de senha (a senha muda)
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
      {"Cliente E2E", "cliente@e2e.local", "merchant_viewer", merchant.id},
      {"Dev E2E", "dev@e2e.local", "merchant_developer", merchant.id},
      {"Reset E2E", "reset@e2e.local", "platform_operator", nil}
    ] do
  Core.Accounts.create_user!(
    %{name: name, email: email, password: password, role_id: roles[role].id, merchant_id: merchant_id},
    authorize?: false
  )
end

other_merchant =
  Core.Merchants.create_merchant!(
    %{name: "Outra Loja E2E", document: "12345678909", email: "outra@e2e.local"},
    authorize?: false
  )

# Provedor sandbox (credenciais fictícias: nenhuma chamada real é feita pelo seed)
provider =
  Core.Providers.create_provider!(
    %{
      name: "BrasilCash Sandbox E2E",
      kind: :brasil_cash,
      environment: :sandbox,
      credentials: %{
        "client_id" => "e2e-client",
        "client_secret" => "e2e-secret",
        "username" => "e2e-user",
        "password" => "e2e-pass",
        "webhook_secret" => "whsec_e2e",
        "pix_key" => "11222333000181"
      }
    },
    authorize?: false
  )

for method <- [:pix_in, :pix_out] do
  Core.Providers.create_merchant_provider!(
    %{merchant_id: merchant.id, provider_id: provider.id, method: method},
    authorize?: false
  )
end

Core.Merchants.create_api_key!(
  %{name: "Chave E2E", mode: :test, permissions: Core.Authz.api_key_permissions(), merchant_id: merchant.id},
  authorize?: false
)

endpoint =
  Core.Webhooks.create_webhook_endpoint!(
    %{url: "https://loja.e2e.local/hooks", events: ["charge.paid", "payout.completed"], merchant_id: merchant.id},
    authorize?: false
  )

# Operações gravadas direto (Ash.Seed não executa as actions, então não chama o provedor)
now = DateTime.utc_now()

for {owner, amount, status, ref} <- [
      {merchant, 2590, :paid, "pedido-e2e-1"},
      {merchant, 1500, :pending, "pedido-e2e-2"},
      {merchant, 990, :failed, "pedido-e2e-3"},
      {other_merchant, 4200, :paid, "pedido-outra-1"}
    ] do
  Ash.Seed.seed!(Core.Payments.Charge, %{
    merchant_id: owner.id,
    provider_id: provider.id,
    mode: :test,
    txid: :crypto.strong_rand_bytes(20) |> Base.encode32(padding: false),
    amount_cents: amount,
    external_id: ref,
    status: status,
    paid_amount_cents: if(status == :paid, do: amount),
    paid_at: if(status == :paid, do: now),
    expires_at: DateTime.add(now, 3600),
    pix_copy_paste: "00020126580014br.gov.bcb.pix#{ref}6304ABCD"
  })
end

for {amount, status} <- [{10_000, :completed}, {5_000, :processing}] do
  Ash.Seed.seed!(Core.Payments.Payout, %{
    merchant_id: merchant.id,
    provider_id: provider.id,
    mode: :test,
    amount_cents: amount,
    key_type: :cpf,
    key: "12345678909",
    status: status,
    fee_cents: 50,
    completed_at: if(status == :completed, do: now)
  })
end

Ash.Seed.seed!(Core.Webhooks.WebhookDelivery, %{
  merchant_id: merchant.id,
  webhook_endpoint_id: endpoint.id,
  event_id: Ecto.UUID.generate(),
  event_type: "charge.paid",
  payload: %{"type" => "charge.paid", "data" => %{"id" => "e2e"}},
  status: :failed,
  attempts: 7,
  last_error: "HTTP 500",
  response_status: 500,
  next_attempt_at: now
})

IO.puts("e2e: dados semeados em #{database}")

endpoint_config = Application.fetch_env!(:gateway, Web.Endpoint)
Application.put_env(:gateway, Web.Endpoint, Keyword.put(endpoint_config, :server, true))
:ok = Supervisor.terminate_child(Core.Supervisor, Web.Endpoint)
{:ok, _} = Supervisor.restart_child(Core.Supervisor, Web.Endpoint)
IO.puts("e2e: servidor em http://localhost:#{System.get_env("PORT")}")
