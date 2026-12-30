import { Head, Link, usePage } from "@inertiajs/react";
import { ArrowRight, BanknoteArrowDown, BanknoteArrowUp } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { BrandLogo } from "@/components/brand-logo";
import { CylinderNumber } from "@/components/cylinder-number";
import { LanguageMenu } from "@/components/language-menu";
import { LiveWorldMap, type ScreenPoint } from "@/components/live-world-map";
import { RollingNumber } from "@/components/rolling-number";
import { ThemeToggle } from "@/components/theme-toggle";
import { TransferParticle } from "@/components/transfer-particle";
import { Button } from "@/components/ui/button";
import { useLiveActivity } from "@/hooks/use-live-activity";
import { formatMoney } from "@/lib/format";
import { LIVE_REGION_BY_NAME, type LiveEvent } from "@/lib/live-activity";
import { cn } from "@/lib/utils";
import PublicLayout from "@/layouts/public-layout";

/** Vidro fosco das formas do contador: sem borda, só desfoque/saturação do mapa atrás e um véu do fundo. */
const GLASS = "bg-background/60 backdrop-blur-xl backdrop-saturate-150";

export default function Home() {
  const { t, i18n } = useTranslation();
  const { auth } = usePage().props;
  const panel = auth.user ? { href: "/dashboard", label: t("home.goToPanel") } : { href: "/login", label: t("home.signIn") };
  const live = useLiveActivity();
  const integer = new Intl.NumberFormat(i18n.language);
  const rate = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // as taxas vão às rodas em décimos (a casa decimal também é uma roda)
  const formatTenths = (tenths: number) => rate.format(tenths / 10);
  // nome do país no idioma da página (as cidades são nomes próprios e vêm do dado)
  const countries = new Intl.DisplayNames([i18n.language], { type: "region" });
  const spotlightRegion = live.spotlight && LIVE_REGION_BY_NAME[live.spotlight.region];
  const charge = live.spotlight?.kind === "charge";

  // quando o tooltip fecha, o ponto vira uma partícula que voa até o total
  const totalRef = useRef<HTMLParagraphElement>(null);
  const [particles, setParticles] = useState<{ id: number; from: ScreenPoint; kind: LiveEvent["kind"] }[]>([]);
  const launchParticle = useCallback((event: LiveEvent, from: ScreenPoint) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setParticles((current) => [...current, { id: event.id, from, kind: event.kind }]);
  }, []);

  return (
    <div className="relative flex h-svh flex-col overflow-hidden bg-background">
      <Head title={t("home.title")} />
      <h1 className="sr-only">{t("home.title")}</h1>

      {/* o mapa cobre a página inteira, inclusive atrás do header transparente; o mapa em si fica abaixo dele (pt-16) */}
      <LiveWorldMap
        className="absolute inset-0 pt-16 duration-1000 animate-in fade-in-0"
        // máscaras combinadas (interseção): limpa os pontos em volta da logo e dos itens da direita no header (bordas do
        // container de 80rem + padding); atrás do contador quem cuida da leitura é o vidro do painel
        style={{
          maskImage: [
            "radial-gradient(ellipse 9rem 3.5rem at calc(max(0px, (100% - 80rem) / 2) + 6rem) 2rem, transparent 55%, #000 100%)",
            "radial-gradient(ellipse 15rem 3.5rem at calc(100% - max(0px, (100% - 80rem) / 2) - 10rem) 2rem, transparent 55%, #000 100%)",
          ].join(", "),
          maskComposite: "intersect",
        }}
        heat={live.heat}
        spotlight={live.spotlight}
        onSpotlightEnd={launchParticle}
        label={t("home.live.mapLabel")}
        spotlightContent={
          live.spotlight && (
            <div className="flex min-w-60 items-center gap-3">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full",
                  charge ? "bg-positive/15 text-positive" : "bg-negative/15 text-negative",
                )}
              >
                {charge ? <BanknoteArrowDown className="size-4" /> : <BanknoteArrowUp className="size-4" />}
              </span>
              <span className="flex min-w-0 flex-col text-left">
                <span className="truncate text-xs font-medium">
                  {live.spotlight.region}
                  {spotlightRegion && `, ${countries.of(spotlightRegion.country)}`}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {t(charge ? "home.live.chargeEvent" : "home.live.payoutEvent")}
                </span>
              </span>
              <span
                className={cn(
                  "ml-auto pl-2 text-right text-base font-bold tabular-nums",
                  charge ? "text-positive" : "text-negative",
                )}
              >
                {charge ? "+" : "−"}
                {formatMoney(live.spotlight.amount)}
              </span>
            </div>
          )
        }
      />

      {particles.map((particle) => (
        <TransferParticle
          key={particle.id}
          from={particle.from}
          kind={particle.kind}
          target={totalRef}
          onDone={() => setParticles((current) => current.filter((p) => p.id !== particle.id))}
        />
      ))}

      <header className="relative z-20 mx-auto flex h-16 w-full max-w-7xl shrink-0 items-center justify-between px-6">
        <Link href="/">
          <BrandLogo />
        </Link>
        <div className="flex items-center gap-1">
          <Button variant="ghost" asChild className="hidden sm:inline-flex">
            <Link href="/docs">{t("home.nav.docs")}</Link>
          </Button>
          <LanguageMenu />
          <ThemeToggle />
          <Button size="sm" asChild data-testid="home-panel-link" className="ml-1">
            <Link href={panel.href}>
              {panel.label}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </header>

      {/* pb-16 compensa a altura do header: o bloco fica no centro exato da tela */}
      <main className="relative flex min-h-0 flex-1 flex-col justify-center pb-16">
        {/* sem caixa: cada linha tem a própria forma de vidro, do tamanho do conteúdo (só desfoque e um véu leve) */}
        <section className="relative z-10 mx-auto flex max-w-[calc(100%-2rem)] flex-col items-center gap-1.5 text-center duration-700 animate-in fade-in-0 slide-in-from-bottom-2">
          <p className={cn(GLASS, "rounded-full px-2.5 py-0.5 text-sm text-muted-foreground")}>{t("home.live.total")}</p>
          <p
            ref={totalRef}
            data-testid="live-total"
            className="py-1 text-6xl font-semibold tracking-tight tabular-nums sm:text-8xl"
          >
            <CylinderNumber value={live.total} format={formatMoney} />
          </p>
          <dl className={cn(GLASS, "grid grid-cols-3 divide-x divide-border rounded-xl py-1.5")}>
            <div className="flex flex-col items-center gap-0.5 px-4">
              <dt className="text-xs text-muted-foreground">{t("home.live.transactionsToday")}</dt>
              <dd className="text-xl font-semibold tabular-nums">
                <RollingNumber value={live.count} format={integer.format} />
              </dd>
            </div>
            <div className="flex flex-col items-center gap-0.5 px-4">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="size-2 rounded-full bg-positive" />
                {t("home.live.chargesPerSecond")}
              </dt>
              <dd data-testid="live-charges-rate" className="text-xl font-semibold tabular-nums">
                <RollingNumber value={live.perSecond.charge * 10} format={formatTenths} />
              </dd>
            </div>
            <div className="flex flex-col items-center gap-0.5 px-4">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="size-2 rounded-full bg-negative" />
                {t("home.live.payoutsPerSecond")}
              </dt>
              <dd data-testid="live-payouts-rate" className="text-xl font-semibold tabular-nums">
                <RollingNumber value={live.perSecond.payout * 10} format={formatTenths} />
              </dd>
            </div>
          </dl>
        </section>
      </main>
    </div>
  );
}

Home.layout = PublicLayout;
