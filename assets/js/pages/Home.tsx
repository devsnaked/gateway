import { Head, Link, usePage } from "@inertiajs/react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  KeyRound,
  Layers,
  LockKeyhole,
  QrCode,
  Settings2,
  ShieldCheck,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { BrandLogo } from "@/components/brand-logo";
import { PreferencesMenu } from "@/components/preferences-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PublicLayout from "@/layouts/public-layout";

const FEATURES: { key: string; icon: LucideIcon }[] = [
  { key: "providers", icon: Layers },
  { key: "pix", icon: QrCode },
  { key: "webhooks", icon: Webhook },
  { key: "rbac", icon: ShieldCheck },
  { key: "api", icon: BookOpen },
  { key: "security", icon: LockKeyhole },
];

const CHARGE_REQUEST = `curl -X POST https://gateway.example.com/api/v1/charges \\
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

const PAYOUT_REQUEST = `curl -X POST https://gateway.example.com/api/v1/payouts \\
  -H "Authorization: Bearer gw_live_..." \\
  -d '{"amount_cents": 10000, "key_type": "cpf",
       "key": "12345678909", "external_id": "repasse-7"}'`;

const WEBHOOK_EXAMPLE = `POST https://seu-sistema.com/webhooks/gateway
x-gateway-event: charge.paid
x-gateway-signature: t=1767000000,v1=5f2b…

{ "type": "charge.paid", "data": { "id": "6f1c…", "status": "paid" } }`;

/** Atraso de animação de entrada para escalonar os blocos. */
const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms`, animationFillMode: "both" });

function Code({ children }: { children: ReactNode }) {
  return (
    <pre className="overflow-x-auto rounded-lg border bg-muted/50 p-4 font-mono text-xs leading-relaxed">{children}</pre>
  );
}

function Section({ id, title, subtitle, children }: { id: string; title: string; subtitle: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 py-20">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
        <p className="mt-3 text-muted-foreground">{subtitle}</p>
      </div>
      <div className="mt-12">{children}</div>
    </section>
  );
}

export default function Home() {
  const { t } = useTranslation();
  const { auth } = usePage().props;
  const panel = auth.user ? { href: "/dashboard", label: t("home.goToPanel") } : { href: "/login", label: t("home.signIn") };

  return (
    <div className="min-h-svh bg-background">
      <Head title={t("home.hero.title")} />

      <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4">
          <Link href="/">
            <BrandLogo />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            <Button variant="ghost" size="sm" asChild>
              <a href="#features">{t("home.nav.features")}</a>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <a href="#how">{t("home.nav.how")}</a>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <a href="#api">{t("home.nav.api")}</a>
            </Button>
          </nav>
          <div className="ml-auto flex items-center gap-2">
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
            <Button asChild data-testid="home-panel-link">
              <Link href={panel.href}>{panel.label}</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4">
        {/* Hero */}
        <section className="relative grid items-center gap-12 py-16 lg:grid-cols-2 lg:py-24">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-24 -z-10 h-[480px] bg-[radial-gradient(ellipse_at_top,color-mix(in_oklch,var(--primary)_22%,transparent),transparent_65%)]"
          />
          <div className="space-y-6 duration-700 animate-in fade-in-0 slide-in-from-bottom-4" style={delay(0)}>
            <Badge variant="secondary" className="gap-1.5 px-3 py-1">
              <QrCode className="size-3.5" />
              {t("home.hero.badge")}
            </Badge>
            <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              {t("home.hero.title")}
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground text-pretty">{t("home.hero.subtitle")}</p>
            <div className="flex flex-wrap gap-3">
              <Button size="lg" asChild>
                <Link href={auth.user ? "/dashboard" : "/login"}>
                  {t("home.hero.primary")}
                  <ArrowRight />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <a href="/api/v1/docs">
                  <BookOpen />
                  {t("home.hero.secondary")}
                </a>
              </Button>
            </div>
          </div>

          <div className="duration-700 animate-in fade-in-0 slide-in-from-bottom-8" style={delay(150)}>
            <Card className="mx-auto max-w-md shadow-xl">
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div className="space-y-1">
                  <CardTitle>{t("home.preview.title")}</CardTitle>
                  <CardDescription>{t("home.preview.subtitle")}</CardDescription>
                </div>
                <Badge className="gap-1">
                  <CheckCircle2 className="size-3.5" />
                  {t("home.preview.paid")}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-4xl font-semibold tracking-tight">R$ 25,90</div>
                <Separator />
                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-muted-foreground">{t("home.preview.provider")}</dt>
                    <dd className="font-medium">BrasilCash</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("home.preview.mode")}</dt>
                    <dd>
                      <Badge variant="outline">{t("home.preview.live")}</Badge>
                    </dd>
                  </div>
                </dl>
                <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
                  <Webhook className="size-4 text-primary" />
                  <span>{t("home.preview.webhook")}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Recursos */}
        <Section id="features" title={t("home.features.title")} subtitle={t("home.features.subtitle")}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ key, icon: Icon }, index) => (
              <Card
                key={key}
                className="transition-shadow duration-500 animate-in fade-in-0 slide-in-from-bottom-4 hover:shadow-md"
                style={delay(100 * index)}
              >
                <CardHeader>
                  <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </span>
                  <CardTitle>{t(`home.features.items.${key}.title`)}</CardTitle>
                  <CardDescription>{t(`home.features.items.${key}.description`)}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </Section>

        {/* Como funciona */}
        <Section id="how" title={t("home.how.title")} subtitle={t("home.how.subtitle")}>
          <ol className="grid gap-6 md:grid-cols-4">
            {["1", "2", "3", "4"].map((step) => (
              <li key={step} className="space-y-3">
                <span className="flex size-9 items-center justify-center rounded-full border-2 border-primary text-sm font-semibold text-primary">
                  {step}
                </span>
                <h3 className="font-semibold">{t(`home.how.steps.${step}.title`)}</h3>
                <p className="text-sm text-muted-foreground">{t(`home.how.steps.${step}.description`)}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* API */}
        <Section id="api" title={t("home.code.title")} subtitle={t("home.code.subtitle")}>
          <Card className="mx-auto max-w-3xl">
            <CardContent className="pt-6">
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
            </CardContent>
          </Card>
        </Section>

        {/* Chamada final */}
        <section className="pb-20">
          <Card className="overflow-hidden border-primary/20 bg-primary text-primary-foreground">
            <CardContent className="flex flex-col items-start justify-between gap-6 p-8 md:flex-row md:items-center md:p-12">
              <div className="space-y-2">
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("home.cta.title")}</h2>
                <p className="text-primary-foreground/80">{t("home.cta.subtitle")}</p>
              </div>
              <Button size="lg" variant="secondary" asChild>
                <Link href={panel.href}>
                  <KeyRound />
                  {panel.label}
                </Link>
              </Button>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground md:flex-row">
          <div className="flex items-center gap-3">
            <BrandLogo showName={false} />
            <span>{t("home.footer.rights")}</span>
          </div>
          <nav className="flex gap-1">
            <Button variant="link" size="sm" asChild>
              <a href="/api/v1/docs">{t("home.footer.swagger")}</a>
            </Button>
            <Button variant="link" size="sm" asChild>
              <a href="/api/v1/openapi.json">{t("home.footer.openapi")}</a>
            </Button>
            <Button variant="link" size="sm" asChild>
              <a href="/api/health">{t("home.footer.health")}</a>
            </Button>
          </nav>
        </div>
      </footer>
    </div>
  );
}

Home.layout = PublicLayout;
