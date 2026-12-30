# Gateway — guia para agentes

Gateway de pagamentos Pix multi-provedor. Phoenix 1.8 + Ash 3 (AshPostgres, AshOban, AshCloak, AshAuthentication) sobre PostgreSQL; painel em Inertia v3 + React 19 + TypeScript + Tailwind v4 + shadcn/ui. **Sem LiveView.** OTP app `:gateway`; módulos `Core.*` (domínio, `lib/core`) e `Web.*` (`lib/web`). Comentários, docs e textos de UI em português; identificadores em inglês. Arquitetura e fluxos: `README.md`.

## Regras do projeto

- Antes de terminar: `mix precommit` (warnings como erro, format, testes) **e** `npm --prefix assets run check` (tsc). Mudou tela: rode o E2E (`npm --prefix e2e test`, exige o Postgres do compose).
- **Permissões são policies Ash** com `Core.Authz.Checks.Can`/`CanAccess`; nunca `if` de permissão em controller (só `Web.Plugs.RequirePermission` como porta da página). Permissão nova: catálogo em `lib/core/authz.ex` (com escopos), papéis de sistema em `lib/core/accounts/seeds.ex`, rótulos em `assets/js/locales/*/access.json`.
- `authorize?: false` só em código interno (jobs, webhooks, seeds) e nunca com dados vindos do usuário sem checagem anterior.
- Valores em **centavos** (inteiros). Nada de float para dinheiro.
- Segredos no banco sempre cifrados (AshCloak + `Core.Vault`) e decifrados só sem ator; segredo de chave de API só como hash SHA-256. Segredos são mostrados uma única vez.
- Chamada a provedor **fora** da transação do banco (`after_transaction`) ou em job AshOban; nunca segure transação esperando HTTP na criação.
- Provedor novo = módulo que implementa `Core.Providers.Adapter` + registro em `Core.Providers.Adapters` (passo a passo no README).
- Migrações só via `mix ash.codegen <nome>`; nunca escreva migração à mão.
- Erros de validação: `message` em inglês (msgid) e tradução pt_BR em `priv/gettext/pt_BR/LC_MESSAGES/errors.po` (+ `errors.pot` e `en`).
- HTTP com `Req`; nos testes, `Req.Test` (`Core.ProviderStub` para a BrasilCash).

## Painel (front)

- **Só componentes shadcn** (`assets/js/components/ui`). Depois de `npx shadcn add`, troque `from "cn"` por `from "@/lib/utils"` e remova o pacote `cn` que o CLI instala por engano.
- Dados da página como **deferred props** (`inertia_defer`) com Skeleton no front (`<Deferred>`, `DataTable` sem `rows`); listas por cursor com `Web.Panel.page/4`.
- Texto sempre via i18n (`assets/js/locales/<lang>/<area>.json`, pt-BR e en). Props chegam em camelCase (inclusive `errors` e `filters`).
- Ações escondidas com `useCan()` e barradas no backend.
- Página = rota em `lib/web/router.ex` + controller `render_inertia("Area/Page")` + `assets/js/pages/Area/Page.tsx`. Padrões em `charge_controller.ex` e `pages/Charges/*`.
- Tela nova do painel entra em `assets/js/lib/navigation.ts` (sidebar, breadcrumb e busca Ctrl+K usam a mesma lista, filtrada por permissão). Rotas: `/` é a home pública, o painel começa em `/dashboard`.
- Use os componentes do painel: `StatusBadge`, `ModeBadge`, `CopyValue` (IDs), `DataTable` (Skeleton e estado vazio), `PageHeader`, `DetailList`. Ações de linha sempre no menu ⋯ com `RowActions` (confirmação embutida; ações destrutivas por último).
- Formulário em dialog: sempre `components/form-dialog.tsx` (`FormDialogContent` → `FormDialogHeader` → `FormDialogForm` → `FormDialogBody` + `FormDialogFooter`; `FormSection` para separar blocos). Toda lista tem busca no servidor: `Web.Panel.search_filter/3` + `SearchInput` (`?q=`).
- Imagens do produto no login (`priv/static/images/dashboard-{light,dark}.jpg`) são capturas do painel com `mix demo.seed`; refaça quando o dashboard mudar. A home é uma seção única sem rolagem com o mapa-múndi ao vivo (`components/live-world-map.tsx`: cidades e tooltip; `components/world-canvas.tsx`, em WebGL2: malha de mar e terra com ondas; geometria em `lib/world-map.ts`; dados em `hooks/use-live-activity.ts`, por enquanto mockados); as máscaras de terra `lib/world-dots.ts` são geradas, não edite à mão. Valores com `tabular-nums`; cores só por tokens (`primary`, `chart-*`).
- Dados de demonstração no dev: `mix demo.seed` (usuários por papel no README).
- Mudou a API v1 (campos, status, eventos, erros)? Atualize a documentação do painel: `assets/js/locales/*/docs.json`, `assets/js/lib/docs-samples.ts` e `pages/Docs/Index.tsx`.

## Testes

- ExUnit: `Core.DataCase`/`Web.ConnCase`, fixtures em `test/support/fixtures.ex`, `deferred/3` para resolver deferred props, `AshOban.Test.schedule_and_run_triggers/1` para jobs.
- E2E Playwright em `e2e/` contra servidor real com banco `gateway_e2e` semeado por `priv/repo/e2e_seeds.exs`.
- Windows: NIFs (bcrypt, picosat) compilam com o ambiente do MSVC (`vcvars64.bat`).



<!-- usage-rules-start -->

<!-- phoenix:elixir-start -->
## Elixir guidelines

- Elixir lists **do not support index based access via the access syntax**

  **Never do this (invalid)**:

      i = 0
      mylist = ["blue", "green"]
      mylist[i]

  Instead, **always** use `Enum.at`, pattern matching, or `List` for index based list access, ie:

      i = 0
      mylist = ["blue", "green"]
      Enum.at(mylist, i)

- Elixir variables are immutable, but can be rebound, so for block expressions like `if`, `case`, `cond`, etc
  you *must* bind the result of the expression to a variable if you want to use it and you CANNOT rebind the result inside the expression, ie:

      # INVALID: we are rebinding inside the `if` and the result never gets assigned
      if connected?(socket) do
        socket = assign(socket, :val, val)
      end

      # VALID: we rebind the result of the `if` to a new variable
      socket =
        if connected?(socket) do
          assign(socket, :val, val)
        end

- **Never** nest multiple modules in the same file as it can cause cyclic dependencies and compilation errors
- **Never** use map access syntax (`changeset[:field]`) on structs as they do not implement the Access behaviour by default. For regular structs, you **must** access the fields directly, such as `my_struct.field` or use higher level APIs that are available on the struct if they exist, `Ecto.Changeset.get_field/2` for changesets
- Elixir's standard library has everything necessary for date and time manipulation. Familiarize yourself with the common `Time`, `Date`, `DateTime`, and `Calendar` interfaces by accessing their documentation as necessary. **Never** install additional dependencies unless asked or for date/time parsing (which you can use the `date_time_parser` package)
- Don't use `String.to_atom/1` on user input (memory leak risk)
- Predicate function names should not start with `is_` and should end in a question mark. Names like `is_thing` should be reserved for guards
- Elixir's builtin OTP primitives like `DynamicSupervisor` and `Registry`, require names in the child spec, such as `{DynamicSupervisor, name: MyApp.MyDynamicSup}`, then you can use `DynamicSupervisor.start_child(MyApp.MyDynamicSup, child_spec)`
- Use `Task.async_stream(collection, callback, options)` for concurrent enumeration with back-pressure. The majority of times you will want to pass `timeout: :infinity` as option

## Mix guidelines

- Read the docs and options before using tasks (by using `mix help task_name`)
- To debug test failures, run tests in a specific file with `mix test test/my_test.exs` or run all previously failed tests with `mix test --failed`
- `mix deps.clean --all` is **almost never needed**. **Avoid** using it unless you have good reason

## Test guidelines

- **Always use `start_supervised!/1`** to start processes in tests as it guarantees cleanup between tests
- **Avoid** `Process.sleep/1` and `Process.alive?/1` in tests
  - Instead of sleeping to wait for a process to finish, **always** use `Process.monitor/1` and assert on the DOWN message:

      ref = Process.monitor(pid)
      assert_receive {:DOWN, ^ref, :process, ^pid, :normal}

   - Instead of sleeping to synchronize before the next call, **always** use `_ = :sys.get_state/1` to ensure the process has handled prior messages
<!-- phoenix:elixir-end -->

<!-- phoenix:phoenix-start -->
## Phoenix guidelines

- Remember Phoenix router `scope` blocks include an optional alias which is prefixed for all routes within the scope. **Always** be mindful of this when creating routes within a scope to avoid duplicate module prefixes.

- You **never** need to create your own `alias` for route definitions! The `scope` provides the alias, ie:

      scope "/admin", AppWeb.Admin do
        pipe_through :browser

        live "/users", UserLive, :index
      end

  the UserLive route would point to the `AppWeb.Admin.UserLive` module

- `Phoenix.View` no longer is needed or included with Phoenix, don't use it
<!-- phoenix:phoenix-end -->


<!-- usage-rules-end -->
