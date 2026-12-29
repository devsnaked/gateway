# Gateway

Gateway de pagamentos **Pix multi-provedor**. Clientes (merchants) integram por uma API REST única; o gateway roteia cada operação para o provedor configurado para aquele cliente (BrasilCash é o primeiro), recebe os webhooks dos provedores, mantém o estado das operações e avisa os clientes por webhooks assinados. Um painel web administra clientes, provedores, rotas, chaves, webhooks, usuários e papéis.

## Stack

- **Backend:** Elixir 1.19, Phoenix 1.8, Ash 3 (AshPostgres, AshOban, AshCloak, AshAuthentication), PostgreSQL 17, Oban
- **Painel:** Inertia v3, React 19, TypeScript, Tailwind v4, shadcn/ui, i18next (pt-BR/en)
- **API pública:** REST JSON em `/api/v1`, documentada com OpenAPI (OpenApiSpex)
- **Testes:** ExUnit e Playwright (E2E)

## Arquitetura

```mermaid
flowchart LR
  subgraph Cliente
    sys[Sistema do cliente]
  end
  subgraph Gateway
    api[API v1<br/>Bearer gw_live_/gw_test_]
    pay[Core.Payments<br/>Charge / Payout]
    router[Core.Providers.Router]
    adapter[Adapter do provedor]
    inbound[/webhooks/providers/:id<br/>InboundEvent]
    out[WebhookDelivery<br/>HMAC + retentativas]
    oban[(Oban / AshOban)]
  end
  prov[Provedor<br/>BrasilCash]

  sys -- cria cobrança/pagamento --> api --> pay --> router --> adapter --> prov
  prov -- webhook --> inbound --> oban --> pay
  pay -- mudança de status --> out --> oban -- POST assinado --> sys
```

### Domínios (`lib/core`)

| Domínio | Recursos | Papel |
|---|---|---|
| `Core.Accounts` | User, Role, Token | Login do painel, papéis e permissões |
| `Core.Authz` | catálogo + checks | RBAC: permissões por escopo (`platform`/`merchant`) usadas em todas as policies |
| `Core.Merchants` | Merchant, ApiKey | Clientes do gateway e chaves de API (só hash SHA-256 no banco) |
| `Core.Providers` | Provider, MerchantProvider | Contas nos provedores (credenciais cifradas), rotas por cliente/método/prioridade, adapters |
| `Core.Payments` | Charge, Payout | Cobranças Pix (QR dinâmico) e pagamentos Pix por chave |
| `Core.Webhooks` | WebhookEndpoint, WebhookDelivery, InboundEvent | Webhooks de saída para clientes e de entrada dos provedores |

### Permissões (RBAC)

- Cada **papel** tem um escopo e uma lista de permissões do catálogo (`lib/core/authz.ex`): `dashboard.view`, `merchants.*`, `providers.*`, `routing.manage`, `charges.*`, `payouts.*`, `api_keys.*`, `webhooks.*`, `users.*`, `roles.*`.
- Escopo `platform` enxerga todos os clientes; escopo `merchant` só o próprio cliente. Chaves de API são atores de escopo `merchant` com permissões próprias (`charges.*`, `payouts.*`).
- Papéis de sistema (imutáveis): Administrador e Operador da plataforma; Administrador, Desenvolvedor e Leitura do cliente. Papéis customizados são criados no painel.
- Proteções: ninguém atribui papel com permissão que não tem, nem desativa a si mesmo; cliente suspenso perde o acesso de usuários e chaves.

### Fluxos

- **Cobrança (cash-in):** `POST /api/v1/charges` → roteia o provedor (`pix_in`, ambiente pelo modo da chave: `test`→sandbox, `live`→produção) → grava `pending` → depois do commit emite o QR no provedor (copia e cola). O webhook do provedor marca `paid`. O job `Charge.expire` consulta o provedor antes de expirar, para pegar webhooks perdidos.
- **Pagamento (cash-out):** `POST /api/v1/payouts` → grava `created` → cria a intenção no provedor (`authorized`, nada saiu ainda) → job `Payout.confirm` confirma de forma assíncrona (`processing`) → webhook ou o job `Payout.sync` levam a `completed`/`failed`. O id do pagamento é a chave de idempotência no provedor.
- **Idempotência:** repetir `external_id` com os mesmos dados devolve a mesma operação; com dados diferentes, `409`.
- **Webhooks de entrada:** `POST /webhooks/providers/:provider_id`, assinatura validada pelo adapter, dedup por evento, processados no AshOban. Um provedor só altera operações dele.
- **Webhooks de saída:** a cada mudança de status (`charge.*`, `payout.*`), uma entrega por endpoint inscrito. Header `x-gateway-signature: t=<unix>,v1=<HMAC-SHA256 de "t.corpo">`; retentativas de 30 s a 24 h (7 tentativas); destinos internos bloqueados (SSRF); reenvio manual no painel.

## Rodando

### Desenvolvimento (painel do Cube: actions `db` e `api`)

```sh
cp .env.example .env              # preencha os segredos (comandos no próprio arquivo)
docker compose up -d db           # Postgres em localhost:5442
mix setup                         # deps, banco, seed (admin@gateway.local / admin12345), assets
mix phx.server                    # http://localhost:4010 (watchers de esbuild/tailwind)
```

No Windows, os NIFs (bcrypt, picosat) precisam do ambiente do MSVC na primeira compilação (`vcvars64.bat`).

#### Dados de demonstração

`mix demo.seed` popula o banco de dev (só roda em `*_dev`, pode repetir sem duplicar): 3 clientes, provedores BrasilCash de homologação e produção com rotas, chaves de API, endpoints de webhook e ~30 dias de cobranças, pagamentos e entregas.

| Usuário | Papel | Senha |
|---|---|---|
| admin@gateway.local | Administrador da plataforma | admin12345 |
| operador@gateway.local | Operador da plataforma | demo12345 |
| admin@lojaexemplo.com.br | Administrador do cliente (Loja Exemplo) | demo12345 |
| dev@lojaexemplo.com.br | Desenvolvedor do cliente | demo12345 |
| financeiro@lojaexemplo.com.br | Leitura do cliente | demo12345 |

As credenciais dos provedores demo são fictícias: "Testar conexão" falha até você colocar as de homologação reais.

### Docker (release de produção: action `api (docker)`)

```sh
docker compose up --build         # http://localhost:4011
```

O container cria o banco `gateway_prod`, migra, garante os papéis de sistema, cria o admin de `ADMIN_EMAIL`/`ADMIN_PASSWORD` (se não houver usuários) e sobe o servidor.

#### Email (recuperação de senha)

"Esqueci minha senha" no login (`/forgot-password`) envia um link de uso único, válido por 1 hora (`/reset-password/<token>`); definir a senha nova encerra todas as sessões abertas do usuário. A resposta é sempre a mesma, exista ou não o email, e só usuários ativos recebem o link.

- **Dev:** os emails ficam na caixa local em `/dev/mailbox` (JSON em `/dev/mailbox/json`); nada sai da máquina.
- **Produção:** defina `SMTP_HOST` (e `SMTP_PORT`, padrão 587, `SMTP_USERNAME`, `SMTP_PASSWORD`; TLS quando o servidor oferecer). Sem `SMTP_HOST` o envio só vai para o log (apenas o destinatário) e a release avisa no boot. Remetente em `MAIL_FROM` (padrão `Gateway <no-reply@localhost>`).

### Endereços

- Página inicial pública: `/`; painel: `/dashboard` (login em `/login`, recuperação de senha em `/forgot-password`)
- Caixa de emails do dev: `/dev/mailbox`
- Documentação de integração (exige login): `/docs`; exemplos em cURL, Node.js, Python e PHP gerados de `assets/js/lib/docs-samples.ts`
- API: `/api/v1/charges`, `/api/v1/payouts`; spec em `/api/v1/openapi.json` e Swagger em `/api/v1/docs`
- Webhooks dos provedores: `/webhooks/providers/<id do provedor>` (a URL aparece no detalhe do provedor)
- Health: `/api/health`

## Testes

```sh
mix test                          # ExUnit (precisa do Postgres)
npm --prefix assets run check     # tsc do painel
npm --prefix e2e test             # Playwright: sobe o Phoenix na porta 4020 com o banco gateway_e2e semeado
mix precommit                     # antes de commitar
```

## Como adicionar um provedor

1. Crie `lib/core/providers/<nome>.ex` com `@behaviour Core.Providers.Adapter` e implemente:
   - `methods/0`: `[:pix_in, :pix_out]` (os que o provedor suporta);
   - `fields/0`: campos da conta (`%{key, secret?, required?}`). Todos ficam cifrados; os `secret?` nunca voltam para a tela;
   - `create_charge/2`, `get_charge/2`: QR dinâmico identificado pelo `txid` do gateway;
   - `create_payout/2`, `confirm_payout/2`, `cancel_payout/2`, `get_payout/2`: pagamento por chave em dois passos (use `external_id`/`idempotency_key` recebidos);
   - `balance/1`: usado no "Testar conexão";
   - `verify_webhook/3` e `parse_webhook/2`: valide a assinatura e converta o payload em `Core.Providers.Event` (`:charge_paid`, `:payout_completed`, `:payout_failed`, ...; `:ignored` para o resto).
   Falhas sempre como `{:error, %Core.Providers.Error{}}`, com `retryable?: true` para rede/5xx/429.
2. Registre o tipo em `Core.Providers.Adapters` (`@adapters %{brasil_cash: ..., novo: Core.Providers.Novo}`).
3. Traduza o nome do tipo e os rótulos dos campos em `assets/js/locales/*/providers.json`.
4. Testes com `Req.Test` (veja `test/core/providers/brasil_cash_test.exs`) e configure `req_options` do novo módulo em `config/test.exs`.
5. No painel: cadastre a conta em **Provedores**, teste a conexão, configure o webhook do provedor para a URL exibida e associe a conta aos clientes em **Clientes → Rotas de processamento**.

## Estrutura

- `lib/core/` — domínios Ash (recursos, changes, validations, checks), adapters de provedor, `Core.Release` (setup da release)
- `lib/web/` — router, controllers do painel (Inertia), `api/v1` (API pública + OpenAPI), plugs (sessão, permissão, idioma, chave de API), serializers
- `assets/` — painel React (`js/pages`, `js/components`, `js/components/ui` = shadcn, `js/locales`)
- `e2e/` — testes Playwright
- `priv/repo/` — migrações geradas pelo Ash, `seeds.exs`, `e2e_seeds.exs`
- `config/runtime.exs` — variáveis de produção: `DATABASE_URL`, `SECRET_KEY_BASE`, `CLOAK_KEY`, `TOKEN_SIGNING_SECRET`, `PHX_HOST`, `PORT`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `MAIL_FROM`
