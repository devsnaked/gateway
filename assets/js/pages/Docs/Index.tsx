import { ExternalLink, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  CodeBlock,
  CodeTabs,
  Endpoint,
  FieldTable,
  LanguageContext,
  SectionTitle,
  SubTitle,
  Text,
  ValueTable,
  type FieldRow,
} from "@/components/docs/doc-parts";
import { StatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import {
  CHARGE_OBJECT,
  CONFLICT_RESPONSE,
  ERROR_RESPONSE,
  LIST_RESPONSE,
  PAYOUT_OBJECT,
  WEBHOOK_REQUEST,
  WEBHOOK_VERIFY,
  requestSample,
  type Language,
  type RequestSpec,
} from "@/lib/docs-samples";
import { cn } from "@/lib/utils";

interface Props {
  baseUrl: string;
}

const NAV: { group: string; ids: string[] }[] = [
  { group: "start", ids: ["overview", "quickstart", "authentication", "environments"] },
  { group: "resources", ids: ["charges", "payouts", "webhooks"] },
  { group: "concepts", ids: ["idempotency", "pagination", "errors", "reference"] },
];
const SECTION_IDS = NAV.flatMap((group) => group.ids);

const LANGUAGES: Language[] = ["curl", "node", "python", "php"];

const CREATE_CHARGE: RequestSpec = {
  method: "POST",
  path: "/charges",
  body: {
    amount_cents: 2590,
    description: "Pedido 42",
    external_id: "pedido-42",
    expires_in_seconds: 3600,
    payer: { name: "Ana Souza", document: "12345678909" },
  },
};
const CREATE_PAYOUT: RequestSpec = {
  method: "POST",
  path: "/payouts",
  body: { amount_cents: 10000, key_type: "cpf", key: "123.456.789-09", description: "Repasse dezembro", external_id: "repasse-7" },
};

const CHARGE_PARAMS: FieldRow[] = [
  { name: "amount_cents", type: "integer", required: true, description: "docs.charges.params.amount_cents" },
  { name: "description", type: "string", required: false, description: "docs.charges.params.description" },
  { name: "external_id", type: "string", required: false, description: "docs.charges.params.external_id" },
  { name: "expires_in_seconds", type: "integer", required: false, description: "docs.charges.params.expires_in_seconds" },
  { name: "payer", type: "object", required: false, description: "docs.charges.params.payer" },
];
const PAYOUT_PARAMS: FieldRow[] = [
  { name: "amount_cents", type: "integer", required: true, description: "docs.payouts.params.amount_cents" },
  { name: "key_type", type: "string", required: true, description: "docs.payouts.params.key_type" },
  { name: "key", type: "string", required: true, description: "docs.payouts.params.key" },
  { name: "description", type: "string", required: false, description: "docs.payouts.params.description" },
  { name: "external_id", type: "string", required: false, description: "docs.payouts.params.external_id" },
];
const LIST_PARAMS = (status: "chargeStatus" | "payoutStatus"): FieldRow[] => [
  { name: "status", type: "string", required: false, description: `docs.listParams.${status}` },
  { name: "external_id", type: "string", required: false, description: "docs.listParams.external_id" },
  { name: "limit", type: "integer", required: false, description: "docs.listParams.limit" },
  { name: "cursor", type: "string", required: false, description: "docs.listParams.cursor" },
];

const CHARGE_FIELDS: [string, string][] = [
  ["id", "string"],
  ["object", "string"],
  ["mode", "string"],
  ["status", "string"],
  ["amount_cents", "integer"],
  ["paid_amount_cents", "integer | null"],
  ["description", "string | null"],
  ["external_id", "string | null"],
  ["txid", "string"],
  ["pix_copy_paste", "string | null"],
  ["end_to_end_id", "string | null"],
  ["payer", "object | null"],
  ["payer_info", "object | null"],
  ["failure_reason", "string | null"],
  ["expires_at", "datetime | null"],
  ["paid_at", "datetime | null"],
  ["refunded_at", "datetime | null"],
  ["created_at", "datetime"],
];
const PAYOUT_FIELDS: [string, string][] = [
  ["id", "string"],
  ["object", "string"],
  ["mode", "string"],
  ["status", "string"],
  ["amount_cents", "integer"],
  ["fee_cents", "integer | null"],
  ["key_type", "string"],
  ["key", "string"],
  ["description", "string | null"],
  ["external_id", "string | null"],
  ["end_to_end_id", "string | null"],
  ["receiver", "object | null"],
  ["failure_code", "string | null"],
  ["failure_reason", "string | null"],
  ["completed_at", "datetime | null"],
  ["created_at", "datetime"],
];

const CHARGE_STATUSES = ["pending", "paid", "expired", "failed", "refunded"];
const PAYOUT_STATUSES = ["created", "authorized", "processing", "completed", "failed", "returned"];
const EVENTS = [
  "charge.created",
  "charge.paid",
  "charge.expired",
  "charge.failed",
  "charge.refunded",
  "payout.processing",
  "payout.completed",
  "payout.failed",
  "payout.returned",
];
const ERROR_CODES: [string, number][] = [
  ["unauthorized", 401],
  ["forbidden", 403],
  ["not_found", 404],
  ["conflict", 409],
  ["validation_error", 422],
];
const PERMISSIONS = ["charges.read", "charges.create", "payouts.read", "payouts.create"];
const KEY_TYPES = ["cpf", "cnpj", "email", "phone", "evp"];

/** Bloco em duas colunas (texto | código), como nas referências de API. */
function Split({ children, code }: { children: ReactNode; code: ReactNode }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <div className="min-w-0 space-y-4">{children}</div>
      <div className="min-w-0 space-y-3">{code}</div>
    </div>
  );
}

/** Seção acompanhada pela navegação lateral. */
function useActiveSection() {
  const [active, setActive] = useState(SECTION_IDS[0]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        if (visible.length > 0) setActive(visible[0].target.id);
      },
      { rootMargin: "-64px 0px -70% 0px" },
    );
    SECTION_IDS.forEach((id) => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, []);

  return active;
}

export default function DocsIndex({ baseUrl }: Props) {
  const { t } = useTranslation();
  const active = useActiveSection();
  const [language, setLanguage] = useState<Language>(() => (localStorage.getItem("docs-language") as Language) || "curl");
  const languageContext = useMemo(
    () => ({
      language,
      setLanguage: (next: Language) => {
        localStorage.setItem("docs-language", next);
        setLanguage(next);
      },
    }),
    [language],
  );

  const samples = (spec: RequestSpec) =>
    Object.fromEntries(LANGUAGES.map((item) => [item, requestSample(spec, baseUrl, item)])) as Record<Language, string>;

  const fields = (area: "charges" | "payouts", list: [string, string][]): FieldRow[] =>
    list.map(([name, type]) => ({ name, type, description: `docs.${area}.fields.${name}` }));

  return (
    <LanguageContext.Provider value={languageContext}>
      <PageHeader title={t("docs.title")} description={t("docs.subtitle")} />

      <div className="grid gap-10 lg:grid-cols-[176px_minmax(0,1fr)]">
        <nav className="hidden lg:block" aria-label={t("docs.onThisPage")}>
          <div className="sticky top-16 space-y-5 text-sm">
            {NAV.map(({ group, ids }) => (
              <div key={group} className="space-y-1">
                <div className="px-2 text-xs font-medium text-muted-foreground">{t(`docs.groups.${group}`)}</div>
                {ids.map((id) => (
                  <a
                    key={id}
                    href={`#${id}`}
                    data-active={active === id}
                    className={cn(
                      "block rounded-md px-2 py-1 text-muted-foreground transition-colors hover:text-foreground",
                      active === id && "bg-muted font-medium text-foreground",
                    )}
                  >
                    {t(`docs.nav.${id}`)}
                  </a>
                ))}
              </div>
            ))}
          </div>
        </nav>

        <article className="min-w-0 space-y-12 pb-24">
          <section className="space-y-4">
            <SectionTitle id="overview">{t("docs.nav.overview")}</SectionTitle>
            <Split code={<CodeBlock title={t("docs.overview.base")} code={baseUrl} language="bash" />}>
              <Text k="docs.overview.p1" />
              <Text k="docs.overview.p2" />
            </Split>
          </section>

          <Separator />

          <section className="space-y-4">
            <SectionTitle id="quickstart">{t("docs.nav.quickstart")}</SectionTitle>
            <Split
              code={
                <>
                  <CodeTabs title={t("docs.request")} samples={samples(CREATE_CHARGE)} />
                  <CodeBlock title={t("docs.response")} code={CHARGE_OBJECT} />
                </>
              }
            >
              <ol className="space-y-3">
                {["s1", "s2", "s3", "s4"].map((step, index) => (
                  <li key={step} className="flex gap-3">
                    <span className="font-mono text-xs leading-6 text-muted-foreground">{`0${index + 1}`}</span>
                    <Text k={`docs.quickstart.${step}`} />
                  </li>
                ))}
              </ol>
            </Split>
          </section>

          <Separator />

          <section className="space-y-4">
            <SectionTitle id="authentication">{t("docs.nav.authentication")}</SectionTitle>
            <Split
              code={
                <CodeBlock
                  title={t("docs.request")}
                  code={`curl "${baseUrl}/charges" \\\n  -H "Authorization: Bearer gw_test_..."`}
                  language="bash"
                />
              }
            >
              <Text k="docs.authentication.p1" />
              <Text k="docs.authentication.p2" />
              <ValueTable
                header={[t("docs.table.permission"), t("docs.table.description")]}
                rows={PERMISSIONS.map((permission) => [permission, `docs.authentication.perms.${permission}`])}
              />
              <Text k="docs.authentication.p3" />
              <Alert>
                <TriangleAlert />
                <AlertDescription>{t("docs.authentication.warning")}</AlertDescription>
              </Alert>
            </Split>
          </section>

          <Separator />

          <section className="space-y-4">
            <SectionTitle id="environments">{t("docs.nav.environments")}</SectionTitle>
            <Split
              code={
                <ValueTable
                  header={["mode", t("docs.table.description")]}
                  rows={[
                    ["gw_test_… → test", "docs.envRows.test"],
                    ["gw_live_… → live", "docs.envRows.live"],
                  ]}
                />
              }
            >
              <Text k="docs.environments.p1" />
              <Text k="docs.environments.p2" />
            </Split>
          </section>

          <Separator />

          {/* Cobranças */}
          <section className="space-y-8">
            <div className="space-y-2">
              <SectionTitle id="charges">{t("docs.nav.charges")}</SectionTitle>
              <Text k="docs.charges.intro" />
            </div>

            <Split
              code={
                <>
                  <CodeTabs title={t("docs.request")} samples={samples(CREATE_CHARGE)} />
                  <CodeBlock title={`${t("docs.response")} · 201`} code={CHARGE_OBJECT} />
                </>
              }
            >
              <SubTitle>{t("docs.charges.create.title")}</SubTitle>
              <Endpoint method="POST" path="/v1/charges" />
              <Text k="docs.charges.create.p" />
              <FieldTable rows={CHARGE_PARAMS} />
            </Split>

            <Split code={<CodeTabs title={t("docs.request")} samples={samples({ method: "GET", path: "/charges/0b7e5c1e-2f4a-4d0e-9a51-6c3f2d1b8e90" })} />}>
              <SubTitle>{t("docs.charges.retrieve.title")}</SubTitle>
              <Endpoint method="GET" path="/v1/charges/:id" />
              <Text k="docs.charges.retrieve.p" />
            </Split>

            <Split
              code={
                <>
                  <CodeTabs title={t("docs.request")} samples={samples({ method: "GET", path: "/charges?status=paid&limit=20" })} />
                  <CodeBlock title={t("docs.response")} code={LIST_RESPONSE} />
                </>
              }
            >
              <SubTitle>{t("docs.charges.list.title")}</SubTitle>
              <Endpoint method="GET" path="/v1/charges" />
              <Text k="docs.charges.list.p" />
              <FieldTable rows={LIST_PARAMS("chargeStatus")} />
            </Split>

            <div className="space-y-3">
              <SubTitle>{t("docs.charges.object")}</SubTitle>
              <FieldTable rows={fields("charges", CHARGE_FIELDS)} />
            </div>

            <div className="space-y-3">
              <SubTitle>{t("docs.charges.statuses")}</SubTitle>
              <ValueTable
                header={[t("docs.table.status"), t("docs.table.description")]}
                rows={CHARGE_STATUSES.map((status) => [
                  <span className="flex items-center gap-2">
                    <StatusBadge status={status} />
                    {status}
                  </span>,
                  `docs.charges.status.${status}`,
                ])}
              />
            </div>
          </section>

          <Separator />

          {/* Pagamentos */}
          <section className="space-y-8">
            <div className="space-y-2">
              <SectionTitle id="payouts">{t("docs.nav.payouts")}</SectionTitle>
              <Text k="docs.payouts.intro" />
            </div>

            <Split
              code={
                <>
                  <CodeTabs title={t("docs.request")} samples={samples(CREATE_PAYOUT)} />
                  <CodeBlock title={`${t("docs.response")} · 201`} code={PAYOUT_OBJECT} />
                </>
              }
            >
              <SubTitle>{t("docs.payouts.create.title")}</SubTitle>
              <Endpoint method="POST" path="/v1/payouts" />
              <Text k="docs.payouts.create.p" />
              <FieldTable rows={PAYOUT_PARAMS} />
              <SubTitle>{t("docs.payouts.keys")}</SubTitle>
              <ValueTable
                header={["key_type", t("docs.table.description")]}
                rows={KEY_TYPES.map((type) => [type, `docs.payouts.keyTypes.${type}`])}
              />
            </Split>

            <Split code={<CodeTabs title={t("docs.request")} samples={samples({ method: "GET", path: "/payouts/5d2a9f0c-7b1e-4c3a-8e6d-2f9b1a4c7e35" })} />}>
              <SubTitle>{t("docs.payouts.retrieve.title")}</SubTitle>
              <Endpoint method="GET" path="/v1/payouts/:id" />
              <Text k="docs.payouts.retrieve.p" />
            </Split>

            <Split code={<CodeTabs title={t("docs.request")} samples={samples({ method: "GET", path: "/payouts?external_id=repasse-7" })} />}>
              <SubTitle>{t("docs.payouts.list.title")}</SubTitle>
              <Endpoint method="GET" path="/v1/payouts" />
              <Text k="docs.payouts.list.p" />
              <FieldTable rows={LIST_PARAMS("payoutStatus")} />
            </Split>

            <div className="space-y-3">
              <SubTitle>{t("docs.payouts.object")}</SubTitle>
              <FieldTable rows={fields("payouts", PAYOUT_FIELDS)} />
            </div>

            <div className="space-y-3">
              <SubTitle>{t("docs.payouts.statuses")}</SubTitle>
              <ValueTable
                header={[t("docs.table.status"), t("docs.table.description")]}
                rows={PAYOUT_STATUSES.map((status) => [
                  <span className="flex items-center gap-2">
                    <StatusBadge status={status} />
                    {status}
                  </span>,
                  `docs.payouts.status.${status}`,
                ])}
              />
            </div>
          </section>

          <Separator />

          {/* Webhooks */}
          <section className="space-y-8">
            <div className="space-y-2">
              <SectionTitle id="webhooks">{t("docs.nav.webhooks")}</SectionTitle>
              <Text k="docs.webhooks.intro" />
            </div>

            <div className="space-y-3">
              <SubTitle>{t("docs.webhooks.events")}</SubTitle>
              <ValueTable
                header={[t("docs.table.event"), t("docs.table.description")]}
                rows={EVENTS.map((event) => [event, `docs.webhooks.eventList.${event}`])}
              />
            </div>

            <Split code={<CodeBlock title={t("docs.request")} code={WEBHOOK_REQUEST} language="http" />}>
              <SubTitle>{t("docs.webhooks.payload.title")}</SubTitle>
              <Text k="docs.webhooks.payload.p" />
            </Split>

            <Split code={<CodeTabs title={t("docs.webhooks.signature.title")} samples={WEBHOOK_VERIFY} />}>
              <SubTitle>{t("docs.webhooks.signature.title")}</SubTitle>
              <Text k="docs.webhooks.signature.p1" />
              <Text k="docs.webhooks.signature.p2" />
            </Split>

            <div className="space-y-3">
              <SubTitle>{t("docs.webhooks.retries.title")}</SubTitle>
              <Text k="docs.webhooks.retries.p1" />
              <Text k="docs.webhooks.retries.p2" />
              <Text k="docs.webhooks.retries.p3" />
            </div>
          </section>

          <Separator />

          <section className="space-y-4">
            <SectionTitle id="idempotency">{t("docs.nav.idempotency")}</SectionTitle>
            <Split code={<CodeBlock title={`${t("docs.response")} · 409`} code={CONFLICT_RESPONSE} />}>
              <Text k="docs.idempotency.p1" />
              <Text k="docs.idempotency.p2" />
            </Split>
          </section>

          <Separator />

          <section className="space-y-4">
            <SectionTitle id="pagination">{t("docs.nav.pagination")}</SectionTitle>
            <Split code={<CodeBlock title={t("docs.response")} code={LIST_RESPONSE} />}>
              <Text k="docs.pagination.p1" />
            </Split>
          </section>

          <Separator />

          <section className="space-y-4">
            <SectionTitle id="errors">{t("docs.nav.errors")}</SectionTitle>
            <Split code={<CodeBlock title={`${t("docs.response")} · 422`} code={ERROR_RESPONSE} />}>
              <Text k="docs.errors.p1" />
              <ValueTable
                header={[t("docs.table.code"), t("docs.table.description")]}
                rows={ERROR_CODES.map(([code, status]) => [`${status} ${code}`, `docs.errors.codes.${code}`])}
              />
              <Text k="docs.errors.p2" />
            </Split>
          </section>

          <Separator />

          <section className="space-y-4">
            <SectionTitle id="reference">{t("docs.nav.reference")}</SectionTitle>
            <Text k="docs.reference.p1" />
            <ul className="space-y-2 text-sm">
              {[
                ["/api/v1/docs", "docs.reference.swagger"],
                ["/api/v1/openapi.json", "docs.reference.openapi"],
                ["/api/health", "docs.reference.health"],
              ].map(([href, label]) => (
                <li key={href}>
                  <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
                    {t(label)}
                    <ExternalLink className="size-3.5" />
                  </a>
                  <span className="ml-2 font-mono text-xs text-muted-foreground">{href}</span>
                </li>
              ))}
            </ul>
          </section>
        </article>
      </div>
    </LanguageContext.Provider>
  );
}
