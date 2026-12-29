# Dados de demonstração para o ambiente de dev (mix demo.seed). Idempotente:
# o que já existe é reaproveitado e as operações só são geradas uma vez.
#
# Usuários (senha "demo12345", exceto o admin do seeds.exs):
#   admin@gateway.local             Administrador da plataforma (admin12345)
#   operador@gateway.local          Operador da plataforma
#   admin@lojaexemplo.com.br        Administrador do cliente Loja Exemplo
#   dev@lojaexemplo.com.br          Desenvolvedor do cliente Loja Exemplo
#   financeiro@lojaexemplo.com.br   Leitura do cliente Loja Exemplo
#
# Provedores com credenciais fictícias: o "Testar conexão" vai falhar até você
# colocar credenciais reais de homologação.
require Ash.Query

alias Core.{Accounts, Merchants, Payments, Providers, Webhooks}

database = Core.Repo.config()[:database]

unless String.ends_with?(database, "_dev") do
  raise "demo_seeds só roda no banco de desenvolvimento (atual: #{database})"
end

:rand.seed(:exsss, {2026, 12, 29})
now = DateTime.utc_now()
password = "demo12345"

cnpj = fn base8 ->
  base = String.graphemes(base8 <> "0001") |> Enum.map(&String.to_integer/1)

  digit = fn digits, weights ->
    rest = digits |> Enum.zip(weights) |> Enum.map(fn {d, w} -> d * w end) |> Enum.sum() |> rem(11)
    if rest < 2, do: 0, else: 11 - rest
  end

  d1 = digit.(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  d2 = digit.(base ++ [d1], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  Enum.join(base ++ [d1, d2])
end

find = fn resource, filter -> resource |> Ash.Query.filter(^filter) |> Ash.read_one!(authorize?: false) end
exists? = fn resource, filter -> resource |> Ash.Query.filter(^filter) |> Ash.exists?(authorize?: false) end

roles = Accounts.Seeds.run(admin_email: "admin@gateway.local", admin_password: "admin12345")

merchant = fn name, document, email ->
  find.(Merchants.Merchant, document: document) ||
    Merchants.create_merchant!(%{name: name, document: document, email: email}, authorize?: false)
end

loja = merchant.("Loja Exemplo", cnpj.("11222333"), "contato@lojaexemplo.com.br")
mercado = merchant.("Mercado Central", cnpj.("45723174"), "financeiro@mercadocentral.com.br")
cafe = merchant.("Café do Bairro", "12345678909", "ola@cafedobairro.com.br")
merchants = [loja, mercado, cafe]

for {name, email, role, merchant} <- [
      {"Olívia Operadora", "operador@gateway.local", "platform_operator", nil},
      {"Ana Administradora", "admin@lojaexemplo.com.br", "merchant_admin", loja},
      {"Diego Desenvolvedor", "dev@lojaexemplo.com.br", "merchant_developer", loja},
      {"Fernanda Financeiro", "financeiro@lojaexemplo.com.br", "merchant_viewer", loja}
    ] do
  find.(Accounts.User, email: email) ||
    Accounts.create_user!(
      %{name: name, email: email, password: password, role_id: roles[role].id, merchant_id: merchant && merchant.id},
      authorize?: false
    )
end

credentials = %{
  "client_id" => "demo-client-id",
  "client_secret" => "demo-client-secret",
  "username" => "demo-user",
  "password" => "demo-password",
  "webhook_secret" => "whsec_demo",
  "pix_key" => loja.document
}

provider = fn name, environment ->
  find.(Providers.Provider, name: name) ||
    Providers.create_provider!(
      %{name: name, kind: :brasil_cash, environment: environment, credentials: credentials},
      authorize?: false
    )
end

sandbox = provider.("BrasilCash Homologação", :sandbox)
production = provider.("BrasilCash Produção", :production)

for merchant <- merchants, provider <- [sandbox, production], method <- [:pix_in, :pix_out] do
  find.(Providers.MerchantProvider, merchant_id: merchant.id, provider_id: provider.id, method: method) ||
    Providers.create_merchant_provider!(
      %{merchant_id: merchant.id, provider_id: provider.id, method: method},
      authorize?: false
    )
end

for merchant <- merchants do
  unless exists?.(Merchants.ApiKey, merchant_id: merchant.id) do
    for {name, mode} <- [{"Integração (teste)", :test}, {"Integração (produção)", :live}] do
      Merchants.create_api_key!(
        %{name: name, mode: mode, permissions: Core.Authz.api_key_permissions(), merchant_id: merchant.id},
        authorize?: false
      )
    end
  end

  unless exists?.(Webhooks.WebhookEndpoint, merchant_id: merchant.id) do
    slug = merchant.name |> String.downcase() |> String.replace(~r/[^a-z]+/, "")

    Webhooks.create_webhook_endpoint!(
      %{
        url: "https://#{slug}.example.com/webhooks/gateway",
        events: Core.Webhooks.Events.all(),
        description: "Sistema de pedidos",
        merchant_id: merchant.id
      },
      authorize?: false
    )
  end
end

# Operações: geradas uma vez (se já há cobranças, mantém o que existe)
if Ash.exists?(Payments.Charge, authorize?: false) do
  IO.puts("demo: operações já existem, mantidas")
else
  pick = fn weighted ->
    roll = :rand.uniform()

    Enum.reduce_while(weighted, 0.0, fn {value, weight}, acc ->
      if roll <= acc + weight, do: {:halt, value}, else: {:cont, acc + weight}
    end)
  end

  random_time = fn ->
    DateTime.add(now, -:rand.uniform(30 * 24 * 3600), :second) |> DateTime.truncate(:microsecond)
  end

  names = ~w(João Maria Pedro Ana Lucas Juliana Rafael Camila Bruno Larissa Gabriel Beatriz)
  surnames = ~w(Silva Souza Oliveira Santos Lima Pereira Costa Rodrigues Almeida Carvalho)

  volume = %{"Loja Exemplo" => {90, 1.0}, "Mercado Central" => {60, 2.5}, "Café do Bairro" => {40, 0.3}}

  for merchant <- merchants, {count, scale} <- [Map.fetch!(volume, merchant.name)], n <- 1..count do
    created = random_time.()
    status = pick.([paid: 0.66, pending: 0.08, expired: 0.16, failed: 0.05, refunded: 0.05])
    mode = if :rand.uniform() < 0.85, do: :live, else: :test
    amount = round((500 + :rand.uniform(30_000)) * scale)
    payer = "#{Enum.random(names)} #{Enum.random(surnames)}"
    paid_at = if status in [:paid, :refunded], do: DateTime.add(created, :rand.uniform(1800), :second)

    Ash.Seed.seed!(Payments.Charge, %{
      merchant_id: merchant.id,
      provider_id: if(mode == :live, do: production.id, else: sandbox.id),
      mode: mode,
      txid: :crypto.strong_rand_bytes(20) |> Base.encode32(padding: false),
      amount_cents: amount,
      description: "Pedido ##{1000 + n}",
      external_id: "pedido-#{String.slice(merchant.id, 0, 4)}-#{1000 + n}",
      status: status,
      payer: %{"name" => payer, "document" => "12345678909"},
      payer_info: if(paid_at, do: %{"name" => payer, "document" => "12345678909", "ispb" => "00000000"}),
      paid_amount_cents: if(paid_at, do: amount),
      paid_at: paid_at,
      refunded_at: if(status == :refunded, do: DateTime.add(paid_at, 86_400)),
      end_to_end_id: if(paid_at, do: "E00000000#{Calendar.strftime(paid_at, "%Y%m%d%H%M")}#{:rand.uniform(99_999_999_999)}"),
      failure_reason: if(status == :failed, do: "chave is required"),
      expires_in_seconds: 3600,
      expires_at: DateTime.add(created, 3600),
      pix_copy_paste: "00020126580014br.gov.bcb.pix0136#{Ecto.UUID.generate()}5204000053039865802BR6304ABCD",
      inserted_at: created,
      updated_at: paid_at || created
    })
  end

  for merchant <- merchants, n <- 1..25 do
    created = random_time.()
    status = pick.([completed: 0.7, processing: 0.08, failed: 0.17, returned: 0.05])
    mode = if :rand.uniform() < 0.85, do: :live, else: :test
    {key_type, key} = Enum.random([{:cpf, "12345678909"}, {:email, "fornecedor#{n}@example.com"}, {:evp, Ecto.UUID.generate()}])

    Ash.Seed.seed!(Payments.Payout, %{
      merchant_id: merchant.id,
      provider_id: if(mode == :live, do: production.id, else: sandbox.id),
      mode: mode,
      amount_cents: 1_000 + :rand.uniform(200_000),
      key_type: key_type,
      key: key,
      description: "Repasse #{n}",
      external_id: "repasse-#{String.slice(merchant.id, 0, 4)}-#{n}",
      status: status,
      provider_ref: Ecto.UUID.generate(),
      fee_cents: 50,
      receiver: %{"name" => "Fornecedor #{n}", "document" => "12345678909"},
      end_to_end_id: if(status in [:completed, :returned], do: "E30507541#{Calendar.strftime(created, "%Y%m%d%H%M")}#{:rand.uniform(99_999_999_999)}"),
      failure_code: if(status == :failed, do: Enum.random(["AC03", "AM04"])),
      failure_reason: if(status == :failed, do: Enum.random(["Conta do recebedor inexistente ou inválida", "Saldo insuficiente"])),
      completed_at: if(status in [:completed, :returned], do: DateTime.add(created, 40)),
      inserted_at: created,
      updated_at: created
    })
  end

  for merchant <- merchants,
      endpoint <- [find.(Webhooks.WebhookEndpoint, merchant_id: merchant.id)],
      n <- 1..12 do
    created = random_time.()
    {status, attempts, response, error} =
      Enum.random([
        {:delivered, 1, 200, nil},
        {:delivered, 1, 200, nil},
        {:delivered, 2, 200, nil},
        {:pending, 3, 503, "HTTP 503"},
        {:failed, 7, 500, "HTTP 500"}
      ])

    event_id = Ecto.UUID.generate()
    type = Enum.random(["charge.paid", "charge.expired", "payout.completed", "payout.failed"])

    Ash.Seed.seed!(Webhooks.WebhookDelivery, %{
      merchant_id: merchant.id,
      webhook_endpoint_id: endpoint.id,
      event_id: event_id,
      event_type: type,
      payload: %{"id" => event_id, "type" => type, "data" => %{"object" => "demo", "n" => n}},
      status: status,
      attempts: attempts,
      response_status: response,
      last_error: error,
      last_attempt_at: created,
      delivered_at: if(status == :delivered, do: created),
      next_attempt_at: if(status == :pending, do: DateTime.add(now, 3600), else: created),
      inserted_at: created,
      updated_at: created
    })
  end

  IO.puts("demo: operações geradas")
end

IO.puts("demo: dados de demonstração prontos em #{database}")
