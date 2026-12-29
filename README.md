# Gateway

API em Elixir/Phoenix 1.8 + Ash 3 sobre PostgreSQL (AshPostgres), exposta como JSON:API (AshJsonApi) com OpenAPI/Swagger.

## Stack

- Phoenix 1.8 (somente API, sem HTML/assets), Bandit
- Ash 3, AshPostgres, AshPhoenix, AshJsonApi + OpenApiSpex
- PostgreSQL 17 via Docker Compose

## Estrutura

- `lib/gateway/` — domínio (domínios e recursos Ash), `repo.ex` (AshPostgres.Repo), `release.ex` (setup/migrações na release)
- `lib/web/` — `router.ex`, `ash_json_api_router.ex`, `controllers/` (ex.: `HealthController`)
- `priv/repo/migrations/` e `priv/resource_snapshots/` — gerados pelo Ash (`mix ash.codegen <nome>`), não escrever à mão
- `config/` — `dev.exs`/`test.exs` leem `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`; `runtime.exs` lê `PORT`, `DATABASE_URL`, `SECRET_KEY_BASE`, `PHX_HOST` (prod)
- `Dockerfile`, `rel/overlays/bin/` — release de produção
- `docker-compose.yml` — `db` (Postgres) e `api` (release)

## Rodando em dev

```sh
cp .env.example .env          # e preencha SECRET_KEY_BASE (mix phx.gen.secret)
docker compose up -d db       # Postgres em localhost:5442
mix setup                     # deps + ash.setup (cria banco e migra)
mix phx.server                # http://localhost:4010
```

No Cube, o painel **Gateway** tem as actions `db`, `api` e `api (docker)`.

## Stack completa em Docker

```sh
docker compose up --build     # API em http://localhost:4011
```

O container cria o banco `gateway_prod` (se não existir), roda as migrações e sobe o servidor.

## Endpoints

- `GET /api/health` — 200 `{"status":"ok","database":"ok"}` ou 503 se o banco não responde
- `/api/json/*` — rotas JSON:API dos domínios Ash registrados em `Web.AshJsonApiRouter`
- `/api/json/open_api` — spec OpenAPI; `/api/json/swaggerui` — Swagger UI
- `/dev/dashboard` — LiveDashboard (apenas dev)

## Comandos

- Testes: `mix test` (precisa do Postgres no ar)
- Antes de commitar: `mix precommit`
- Nova migração a partir dos recursos: `mix ash.codegen <nome>` e `mix ash.migrate`
