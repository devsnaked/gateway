import { MapPin, Server } from "lucide-react";
import { memo } from "react";
import { useTranslation } from "react-i18next";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { WaveAnchor } from "@/components/wave-anchor";
import { MAP_PILL } from "@/lib/glass";
import { PARTNER_POINTS, SERVER_POINTS } from "@/lib/partners";
import { cn } from "@/lib/utils";

/** Quando os marcadores começam a aparecer (ms): depois que a onda de entrada do mapa passou pela América do Sul. */
const ENTER_DELAY_MS = 900;
/** Intervalo entre um marcador e o próximo na entrada (ms). */
const STAGGER_MS = 60;

/** Tooltip de um marcador: a mesma pílula dos tooltips das transações, com o nome e o detalhe (tipo, cidade e país). */
function MarkerTooltip({ title, detail }: { title: string; detail: string }) {
  return (
    // z-[5]: mesma camada do tooltip da transação, abaixo do bloco do total e do header
    <TooltipContent side="top" sideOffset={6} className={cn(MAP_PILL, "z-[5] text-xs [&>span>svg]:hidden!")}>
      <span className="font-medium">{title}</span>
      <span className="text-muted-foreground"> · {detail}</span>
    </TooltipContent>
  );
}

/**
 * Marcadores sobre o mapa (filhos do contêiner do mapa, posição em % da grade). Clientes e parceiros são pinos fixos
 * em gota com a ponta na cidade (cliente cheio, parceiro vazado); servidores do gateway são um quadrado com o ícone de
 * servidor. No hover (ou foco) abre o tooltip de vidro.
 */
export const PartnerMarkers = memo(function PartnerMarkers() {
  const { t, i18n } = useTranslation();
  const countries = new Intl.DisplayNames([i18n.language], { type: "region" });
  const enter = (index: number) => ({ animationDelay: `${ENTER_DELAY_MS + index * STAGGER_MS}ms`, animationFillMode: "both" });

  return (
    <TooltipProvider delayDuration={0}>
      {SERVER_POINTS.map((server, index) => {
        const kind = t("home.partners.server");
        return (
          <WaveAnchor key={server.id} at={server}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={`${kind}, ${server.city}`}
                  data-testid="server-marker"
                  className="absolute top-0 left-0 flex size-5 -translate-1/2 items-center justify-center rounded-md border border-primary/40 bg-background text-primary shadow-sm outline-none duration-500 animate-in fade-in-0 zoom-in-50 hover:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                  style={enter(index)}
                >
                  <Server aria-hidden className="size-3" />
                </button>
              </TooltipTrigger>
              <MarkerTooltip title={kind} detail={`${server.city}, ${countries.of(server.country)}`} />
            </Tooltip>
          </WaveAnchor>
        );
      })}
      {PARTNER_POINTS.map((point, index) => {
        const client = point.kind === "client";
        const kind = t(client ? "home.partners.client" : "home.partners.partner");
        return (
          <WaveAnchor key={point.id} at={point}>
            <Tooltip>
              <TooltipTrigger asChild>
                {/* a ponta da gota (base do ícone) fica sobre a cidade */}
                <button
                  type="button"
                  aria-label={`${point.name}, ${kind}`}
                  data-testid="partner-marker"
                  className="group absolute top-0 left-0 -translate-x-1/2 -translate-y-full rounded-full outline-none duration-500 animate-in fade-in-0 slide-in-from-top-2 focus-visible:ring-2 focus-visible:ring-ring"
                  style={enter(SERVER_POINTS.length + index)}
                >
                  <MapPin
                    aria-hidden
                    strokeWidth={2}
                    className={cn(
                      "size-5 origin-bottom drop-shadow-sm transition-transform group-hover:scale-115",
                      client ? "fill-primary text-background" : "fill-background text-primary",
                    )}
                  />
                </button>
              </TooltipTrigger>
              <MarkerTooltip title={point.name} detail={`${kind} · ${point.city}, ${countries.of(point.country)}`} />
            </Tooltip>
          </WaveAnchor>
        );
      })}
    </TooltipProvider>
  );
});
