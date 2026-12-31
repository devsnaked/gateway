import { Head, Link, usePage } from "@inertiajs/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import { BrandLogo } from "@/components/brand-logo";
import { CylinderNumber } from "@/components/cylinder-number";
import { DayVolumeSparkline } from "@/components/day-volume-sparkline";
import { IntentStatusIcon } from "@/components/intent-status-icon";
import { LanguageMenu } from "@/components/language-menu";
import { LiveGlobe } from "@/components/live-globe";
import { LiveWorldMap, type ScreenPoint } from "@/components/live-world-map";
import { RollingNumber } from "@/components/rolling-number";
import { ThemeToggle } from "@/components/theme-toggle";
import { TransferParticle } from "@/components/transfer-particle";
import { Button } from "@/components/ui/button";
import { useLiveActivity } from "@/hooks/use-live-activity";
import { useIsMobile } from "@/hooks/use-mobile";
import { continentSide, type ContinentId } from "@/lib/continents";
import { formatMoney } from "@/lib/format";
import { GLASS_SURFACE } from "@/lib/glass";
import { type LiveEvent } from "@/lib/live-activity";
import { cn } from "@/lib/utils";
import PublicLayout from "@/layouts/public-layout";

/** Rótulo das métricas: pequeno, em caixa alta espaçada e na cor secundária (o valor embaixo é o foco). */
const LABEL = "text-[11px] font-medium tracking-[0.14em] whitespace-nowrap text-muted-foreground uppercase";
/** Largura mínima da tela para o zoom por continente (abaixo não há espaço para dividir mapa e painel). */
const ZOOM_MIN_WIDTH = 768;
/** Quanto o painel do total e o gráfico deslizam para o lado oposto ao continente aproximado. */
const ZOOM_SHIFT = "23vw";
/**
 * Máscaras combinadas (interseção) do mapa: limpam os pontos em volta da logo e dos itens da direita no header (bordas
 * do container de 80rem + padding). Constante: o mapa é memoizado e não deve re-renderizar com a página.
 */
const MAP_MASK: CSSProperties = {
  maskImage: [
    "radial-gradient(ellipse 9rem 3.5rem at calc(max(0px, (100% - 80rem) / 2) + 6rem) 2rem, transparent 55%, #000 100%)",
    "radial-gradient(ellipse 15rem 3.5rem at calc(100% - max(0px, (100% - 80rem) / 2) - 10rem) 2rem, transparent 55%, #000 100%)",
  ].join(", "),
  maskComposite: "intersect",
};

export default function Home() {
  const { t, i18n } = useTranslation();
  const { auth } = usePage().props;
  const panel = auth.user ? { href: "/dashboard", label: t("home.goToPanel") } : { href: "/login", label: t("home.signIn") };
  const live = useLiveActivity();
  // celular: globo 3D no lugar do mapa plano (e sem o zoom por continente, que divide a tela)
  const isMobile = useIsMobile();
  const integer = new Intl.NumberFormat(i18n.language);
  const rate = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // as taxas vão às rodas em décimos (a casa decimal também é uma roda)
  const formatTenths = (tenths: number) => rate.format(tenths / 10);
  // métricas: pontos-base viram porcentagem com duas casas; décimos de segundo viram "1,8 s"
  const percent = new Intl.NumberFormat(i18n.language, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formatBasisPoints = (bp: number) => percent.format(bp / 10000);
  const formatSeconds = (tenths: number) => `${rate.format(tenths / 10)} s`;
  const formatMs = (ms: number) => `${integer.format(Math.round(ms))} ms`;
  // as métricas são lidas da store a cada quadro (as rodas escrevem direto no DOM, sem re-render)
  const shown = live.store.shown;
  const metrics = [
    { key: "approvalRate", read: () => shown.metrics.approval, format: formatBasisPoints },
    { key: "avgConfirmation", read: () => shown.metrics.confirmationTenths, format: formatSeconds },
    { key: "latencyP95", read: () => shown.metrics.latencyP95, format: formatMs },
    { key: "avgTicket", read: () => shown.metrics.avgTicket, format: formatMoney },
    { key: "peakTps", read: () => shown.metrics.peakTps, format: integer.format },
    { key: "activeClients", read: () => shown.metrics.activeClients, format: integer.format },
    { key: "uptime", read: () => shown.metrics.uptime, format: formatBasisPoints },
    { key: "webhooksDelivered", read: () => shown.metrics.webhooks, format: formatBasisPoints },
  ];
  // tooltip de cada transação em fluxo no mapa, como um intent: processando (com a cidade) até a resposta voltar, depois
  // o resultado; uma linha só: ícone, valor e texto (estável: o mapa memoizado não re-renderiza com a página)
  const renderTooltip = useCallback((event: LiveEvent, resolved: boolean) => {
    const succeeded = event.status === "succeeded";
    const result = succeeded ? (event.kind === "charge" ? "home.live.paid" : "home.live.sent") : "home.live.declined";
    return (
      <span className="flex items-center gap-2 text-xs">
        {/* o mesmo ícone do início ao fim: o arco do carregamento fecha e vira ✓ ou ✕ */}
        <IntentStatusIcon resolved={resolved} succeeded={succeeded} />
        <span
          className={cn("font-semibold tabular-nums transition-colors duration-300", resolved && !succeeded && "text-muted-foreground line-through")}
        >
          {event.kind === "charge" ? "+" : "−"}
          {formatMoney(event.amount)}
        </span>
        {/* a cidade dá lugar ao resultado subindo com fade (key troca o elemento para a entrada rodar) */}
        <span
          key={resolved ? "result" : "region"}
          className={cn(
            "text-muted-foreground",
            resolved && "delay-200 duration-300 animate-in fade-in-0 fill-mode-both slide-in-from-bottom-1",
            resolved && (succeeded ? "text-positive" : "text-negative"),
          )}
        >
          {resolved ? t(result) : event.region}
        </span>
      </span>
    );
  }, [t]);

  // quando a resposta de um fluxo volta à cidade, o valor vira uma partícula que voa até o total
  const totalRef = useRef<HTMLParagraphElement>(null);
  // o gráfico do rodapé tem a largura do bloco do contador, para os dois ficarem alinhados
  const sectionRef = useRef<HTMLElement>(null);
  const [blockWidth, setBlockWidth] = useState<number>();
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new ResizeObserver(() => setBlockWidth(section.getBoundingClientRect().width));
    observer.observe(section);
    return () => observer.disconnect();
  }, []);
  const [particles, setParticles] = useState<{ id: number; from: ScreenPoint; kind: LiveEvent["kind"] }[]>([]);
  const launchParticle = useCallback((event: LiveEvent, from: ScreenPoint) => {
    setParticles((current) => [...current, { id: event.id, from, kind: event.kind }]);
  }, []);

  // zoom por continente: clique no mapa aproxima; no oceano, no botão ou com Esc volta ao mundo inteiro
  const [zoom, setZoom] = useState<ContinentId | null>(null);
  const requestZoom = useCallback((continent: ContinentId | null) => {
    if (window.innerWidth < ZOOM_MIN_WIDTH) return;
    setZoom(continent);
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setZoom(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // o painel e o gráfico vão para o lado oposto ao do mapa aproximado
  const shift = {
    transform: zoom ? `translateX(${continentSide(zoom) === "left" ? "" : "-"}${ZOOM_SHIFT})` : "none",
    transition: "transform 900ms cubic-bezier(0.22, 1, 0.36, 1)",
  };

  return (
    <div className="relative flex h-svh flex-col overflow-hidden bg-background">
      <Head title={t("home.title")} />
      <h1 className="sr-only">{t("home.title")}</h1>

      {isMobile ? (
        // celular: globo 3D no alto da tela, o total e as métricas embaixo dele
        <LiveGlobe
          className="absolute inset-x-0 top-14 h-[54svh] duration-1000 animate-in fade-in-0"
          store={live.store}
          renderTooltip={renderTooltip}
          onFlowEnd={launchParticle}
          label={t("home.live.mapLabel")}
        />
      ) : (
        // o mapa cobre a página inteira, inclusive atrás do header transparente; o mapa em si fica abaixo dele (pt-16)
        <LiveWorldMap
          className="absolute inset-0 pt-16 duration-1000 animate-in fade-in-0"
          style={MAP_MASK}
          store={live.store}
          renderTooltip={renderTooltip}
          onFlowEnd={launchParticle}
          zoom={zoom}
          onZoom={requestZoom}
          label={t("home.live.mapLabel")}
        />
      )}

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
          {/* mesmo vidro do tooltip do mapa */}
          <Button
            variant="outline"
            size="sm"
            asChild
            data-testid="home-panel-link"
            className={cn(GLASS_SURFACE, "ml-1 rounded-xl hover:bg-background/55 dark:bg-background/30 dark:hover:bg-background/55")}
          >
            <Link href={panel.href}>
              {panel.label}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </header>

      {/* desktop: pb-16 compensa a altura do header e o bloco fica no centro exato da tela; celular: o bloco desce para
          baixo do globo. O main deixa o mouse passar para o mapa (só o bloco de dados o recebe) */}
      <main className="pointer-events-none relative flex min-h-0 flex-1 flex-col justify-end pb-24 md:justify-center md:pb-16">
        {/* sem caixas: tipografia limpa direto sobre o mapa (rótulos pequenos em caixa alta, valores embaixo) */}
        {/* desliza para o lado oposto ao continente aproximado (num elemento à parte: a seção tem animação de entrada) */}
        <div className="relative mx-auto max-w-[calc(100%-2rem)]" style={shift}>
          {/* com zoom: volta ao mundo inteiro (acima do total, sem empurrar o bloco) */}
          {zoom && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setZoom(null)}
              className={cn(
                GLASS_SURFACE,
                "pointer-events-auto absolute -top-12 left-1/2 z-10 -translate-x-1/2 rounded-full duration-300 animate-in fade-in-0 hover:bg-background/55 dark:bg-background/30 dark:hover:bg-background/55",
              )}
            >
              <ArrowLeft />
              {t("home.map.backToWorld")}
              <span className="text-muted-foreground">· {t(`home.map.continents.${zoom}`)}</span>
            </Button>
          )}
          <section
            ref={sectionRef}
            className="pointer-events-auto relative z-10 flex flex-col items-center text-center duration-700 animate-in fade-in-0 slide-in-from-bottom-2"
          >
            {/* véu suave da cor do fundo atrás dos números (como o respiro da logo): mapa e tooltips passam por baixo sem
                disputar a leitura; elipse com borda bem difusa, sem caixa visível */}
            <div
              aria-hidden
              className="pointer-events-none absolute -inset-x-24 -inset-y-16 -z-10 bg-[radial-gradient(closest-side,var(--background)_45%,color-mix(in_oklch,var(--background)_70%,transparent)_70%,transparent)]"
            />
            <p className={LABEL}>{t("home.live.total")}</p>
            <p
              ref={totalRef}
              data-testid="live-total"
              className="mt-2 text-4xl font-semibold tracking-tight tabular-nums md:text-7xl"
            >
              <CylinderNumber read={() => shown.total} format={formatMoney} />
            </p>

            {/* principais: quantidade e ritmo de entrada e saída (compactos: o total é o destaque) */}
            <dl className="mt-3 flex items-start justify-center gap-4 md:mt-4 md:gap-10">
              <div className="flex flex-col items-center gap-0.5">
                <dt className={cn(LABEL, "text-[9px] md:text-[10px]")}>{t("home.live.transactionsToday")}</dt>
                <dd className="text-lg font-semibold tabular-nums md:text-xl">
                  <RollingNumber read={() => shown.count} format={integer.format} />
                </dd>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <dt className={cn(LABEL, "flex items-center gap-1.5 text-[9px] md:text-[10px]")}>
                  <span className="size-1.5 rounded-full bg-positive" />
                  {t("home.live.chargesPerSecond")}
                </dt>
                <dd data-testid="live-charges-rate" className="text-lg font-semibold tabular-nums md:text-xl">
                  <RollingNumber read={() => shown.charge * 10} format={formatTenths} />
                </dd>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <dt className={cn(LABEL, "flex items-center gap-1.5 text-[9px] md:text-[10px]")}>
                  <span className="size-1.5 rounded-full bg-negative" />
                  {t("home.live.payoutsPerSecond")}
                </dt>
                <dd data-testid="live-payouts-rate" className="text-lg font-semibold tabular-nums md:text-xl">
                  <RollingNumber read={() => shown.payout * 10} format={formatTenths} />
                </dd>
              </div>
            </dl>

            <span aria-hidden className="mt-3 h-px w-12 bg-border md:mt-4" />

            {/* saúde do gateway: métricas secundárias em dois grupos de quatro, com um divisor entre os grupos; no celular
                os rótulos encolhem e quebram linha para caber em quatro colunas (o painel fica baixo e o globo maior) */}
            <dl className="mt-3 grid grid-cols-4 gap-x-3 gap-y-2 md:mt-4 md:gap-x-4 md:gap-y-2.5" data-testid="live-metrics">
              {metrics.map(({ key, read, format }, index) => (
                <Fragment key={key}>
                  {index === 4 && <div aria-hidden className="col-span-full h-px bg-border/60" />}
                  <div className="flex flex-col items-center gap-0.5">
                    <dt className={cn(LABEL, "text-[8px] leading-tight tracking-[0.1em] whitespace-normal md:text-[9px] md:tracking-[0.12em] md:whitespace-nowrap")}>
                      {t(`home.live.${key}`)}
                    </dt>
                    <dd className="text-[11px] font-medium tabular-nums md:text-xs">
                      <RollingNumber read={read} format={format} />
                    </dd>
                  </div>
                </Fragment>
              ))}
            </dl>
          </section>
        </div>
      </main>

      {/* volume do dia por hora, no rodapé da página */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center duration-1000 animate-in fade-in-0 md:bottom-6">
        <div className="flex flex-col items-center gap-1.5" style={shift}>
          <span className={LABEL}>{t("home.live.volumeToday")}</span>
          <DayVolumeSparkline
            data={live.hourly}
            className="pointer-events-auto h-12 md:h-16"
            style={{ width: blockWidth ?? "min(56rem, calc(100vw - 3rem))" }}
          />
        </div>
      </div>
    </div>
  );
}

Home.layout = PublicLayout;
