import { Head, Link, usePage } from "@inertiajs/react";
import { ArrowRight, Settings2 } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { BrandLogo } from "@/components/brand-logo";
import { PreferencesMenu } from "@/components/preferences-menu";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PublicLayout from "@/layouts/public-layout";

const FEATURES = ["charges", "payouts", "webhooks", "api", "sandbox", "security"];

const CHARGE_REQUEST = `curl https://gateway.example.com/api/v1/charges \\
  -H "Authorization: Bearer gw_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{"amount_cents": 2590, "external_id": "pedido-1042"}'`;

const CHARGE_RESPONSE = `{
  "id": "6f1c…",
  "object": "charge",
  "status": "pending",
  "amount_cents": 2590,
  "txid": "K4ZQ7…",
  "pix_copy_paste": "00020126580014br.gov.bcb.pix…"
}`;

const PAYOUT_REQUEST = `curl https://gateway.example.com/api/v1/payouts \\
  -H "Authorization: Bearer gw_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{"amount_cents": 10000, "key_type": "cpf",
       "key": "12345678909", "external_id": "repasse-7"}'`;

const WEBHOOK_EXAMPLE = `POST https://seu-sistema.com/webhooks/gateway
x-gateway-event: charge.paid
x-gateway-signature: t=1767000000,v1=5f2b…

{ "type": "charge.paid", "data": { "id": "6f1c…", "status": "paid" } }`;

function Code({ children }: { children: ReactNode }) {
  return (
    <pre className="overflow-x-auto rounded-md border bg-muted/40 p-4 font-mono text-[13px] leading-relaxed">{children}</pre>
  );
}

function Section({ id, title, subtitle, children }: { id: string; title: string; subtitle: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-16 border-t py-16">
      <div className="grid gap-10 lg:grid-cols-[280px_1fr]">
        <div className="space-y-2">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <div>{children}</div>
      </div>
    </section>
  );
}

export default function Home() {
  const { t } = useTranslation();
  const { auth } = usePage().props;
  const panel = auth.user ? { href: "/dashboard", label: t("home.goToPanel") } : { href: "/login", label: t("home.signIn") };

  const preview: [string, ReactNode][] = [
    [t("home.preview.amount"), <span className="font-medium tabular-nums">R$ 25,90</span>],
    [t("home.preview.method"), t("home.preview.methodValue")],
    [t("home.preview.paidAt"), t("home.preview.paidAtValue")],
    [t("home.preview.endToEnd"), <span className="font-mono text-xs">E1234567820261229…</span>],
    [t("home.preview.event"), <span className="font-mono text-xs">{t("home.preview.eventValue")}</span>],
  ];

  return (
    <div className="min-h-svh bg-background">
      <Head title={t("home.hero.title")} />

      <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-6">
          <Link href="/">
            <BrandLogo />
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-muted-foreground md:flex">
            <a href="#product" className="hover:text-foreground">
              {t("home.nav.product")}
            </a>
            <a href="#how" className="hover:text-foreground">
              {t("home.nav.how")}
            </a>
            <a href="#api" className="hover:text-foreground">
              {t("home.nav.api")}
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="preferences" data-testid="home-preferences">
                  <Settings2 />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48">
                <PreferencesMenu />
              </DropdownMenuContent>
            </DropdownMenu>
            <Button size="sm" asChild data-testid="home-panel-link">
              <Link href={panel.href}>{panel.label}</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6">
        <section className="grid items-center gap-12 py-20 duration-500 animate-in fade-in-0 lg:grid-cols-[1.1fr_1fr] lg:py-28">
          <div className="space-y-6">
            <p className="text-sm font-medium text-primary">{t("home.hero.eyebrow")}</p>
            <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{t("home.hero.title")}</h1>
            <p className="max-w-lg text-base text-muted-foreground text-pretty">{t("home.hero.subtitle")}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button asChild>
                <Link href={auth.user ? "/dashboard" : "/login"}>
                  {t("home.hero.primary")}
                  <ArrowRight />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <a href="/api/v1/docs">{t("home.hero.secondary")}</a>
              </Button>
            </div>
          </div>

          <div className="rounded-lg border bg-card text-sm">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div>
                <div className="font-medium">{t("home.preview.title")}</div>
                <div className="text-xs text-muted-foreground">{t("home.preview.order")}</div>
              </div>
              <StatusBadge status="paid" />
            </div>
            <dl className="divide-y">
              {preview.map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 px-4 py-2.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <Section id="product" title={t("home.features.title")} subtitle={t("home.features.subtitle")}>
          <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((key) => (
              <div key={key} className="space-y-1.5 border-t pt-4">
                <h3 className="text-sm font-semibold">{t(`home.features.items.${key}.title`)}</h3>
                <p className="text-sm text-muted-foreground">{t(`home.features.items.${key}.description`)}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section id="how" title={t("home.how.title")} subtitle={t("home.how.subtitle")}>
          <ol className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {["1", "2", "3", "4"].map((step) => (
              <li key={step} className="flex gap-4">
                <span className="font-mono text-sm text-muted-foreground">{`0${step}`}</span>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold">{t(`home.how.steps.${step}.title`)}</h3>
                  <p className="text-sm text-muted-foreground">{t(`home.how.steps.${step}.description`)}</p>
                </div>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="api" title={t("home.code.title")} subtitle={t("home.code.subtitle")}>
          <Tabs defaultValue="charge">
            <TabsList>
              <TabsTrigger value="charge">{t("home.code.charge")}</TabsTrigger>
              <TabsTrigger value="payout">{t("home.code.payout")}</TabsTrigger>
              <TabsTrigger value="webhook">{t("home.code.webhook")}</TabsTrigger>
            </TabsList>
            <TabsContent value="charge" className="space-y-3">
              <Code>{CHARGE_REQUEST}</Code>
              <p className="text-xs font-medium text-muted-foreground">{t("home.code.response")}</p>
              <Code>{CHARGE_RESPONSE}</Code>
            </TabsContent>
            <TabsContent value="payout">
              <Code>{PAYOUT_REQUEST}</Code>
            </TabsContent>
            <TabsContent value="webhook">
              <Code>{WEBHOOK_EXAMPLE}</Code>
            </TabsContent>
          </Tabs>
        </Section>

        <section className="flex flex-col items-start justify-between gap-4 border-t py-16 md:flex-row md:items-center">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold tracking-tight">{t("home.cta.title")}</h2>
            <p className="text-sm text-muted-foreground">{t("home.cta.subtitle")}</p>
          </div>
          <Button asChild>
            <Link href={panel.href}>
              {panel.label}
              <ArrowRight />
            </Link>
          </Button>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-6 text-xs text-muted-foreground md:flex-row">
          <div className="flex items-center gap-3">
            <BrandLogo showName={false} />
            <span>{t("home.footer.rights")}</span>
          </div>
          <nav className="flex items-center gap-4">
            <a href="/api/v1/docs" className="hover:text-foreground">
              {t("home.footer.swagger")}
            </a>
            <Separator orientation="vertical" className="h-3" />
            <a href="/api/v1/openapi.json" className="hover:text-foreground">
              {t("home.footer.openapi")}
            </a>
            <Separator orientation="vertical" className="h-3" />
            <a href="/api/health" className="hover:text-foreground">
              {t("home.footer.health")}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

Home.layout = PublicLayout;
