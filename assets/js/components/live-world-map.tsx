import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { snapToLandMesh, WorldCanvas } from "@/components/world-canvas";
import { LIVE_REGIONS, type LiveEvent } from "@/lib/live-activity";
import { cn } from "@/lib/utils";
import { WORLD_GRID } from "@/lib/world-dots";
import { MAP_WIDTH, projectToGrid } from "@/lib/world-map";

// mesma posição encaixada em que o canvas acende a cidade: a seta do tooltip cai em cima do ponto
const REGION_POINTS = LIVE_REGIONS.map((region) => ({ name: region.name, ...snapToLandMesh(projectToGrid(region.lat, region.lng)) }));
const REGION_BY_NAME: Record<string, (typeof REGION_POINTS)[number]> = Object.fromEntries(REGION_POINTS.map((point) => [point.name, point]));

/** Ponto na tela, em px do viewport. */
export type ScreenPoint = { x: number; y: number };

type LiveWorldMapProps = {
  heat: Record<string, number>;
  spotlight: LiveEvent | null;
  /** Conteúdo do tooltip da transação em destaque (já traduzido pela página). */
  spotlightContent: ReactNode;
  /** Chamado quando um destaque termina, com a posição na tela do ponto que estava aceso. */
  onSpotlightEnd?: (event: LiveEvent, from: ScreenPoint) => void;
  label: string;
  className?: string;
  style?: CSSProperties;
};

/**
 * Mapa-múndi de pontos (Natural Earth) que ocupa o maior tamanho possível no contêiner sem distorcer, desenhado em
 * canvas com o mar animado: os pontos da malha em volta das cidades com volume recente acendem, e a transação em
 * destaque acende o seu e abre um tooltip ali.
 */
export function LiveWorldMap({ heat, spotlight, spotlightContent, onSpotlightEnd, label, className, style }: LiveWorldMapProps) {
  const focus = spotlight ? REGION_BY_NAME[spotlight.region] : undefined;
  const mapRef = useRef<HTMLDivElement>(null);
  const previous = useRef<LiveEvent | null>(null);

  // quando o destaque troca (ou some), avisa com a posição do ponto que acabou de apagar
  useEffect(() => {
    const ended = previous.current;
    previous.current = spotlight;
    if (!ended || ended.id === spotlight?.id) return;
    const point = REGION_BY_NAME[ended.region];
    const box = mapRef.current?.getBoundingClientRect();
    if (!point || !box) return;
    onSpotlightEnd?.(ended, { x: box.left + (point.x / MAP_WIDTH) * box.width, y: box.top + (point.y / WORLD_GRID.rows) * box.height });
  }, [spotlight, onSpotlightEnd]);

  return (
    <div className={cn("flex size-full items-center justify-center [container-type:size]", className)} style={style}>
      <WorldCanvas mapRef={mapRef} heat={heat} spotlight={spotlight} />
      <div
        ref={mapRef}
        role="img"
        aria-label={label}
        data-testid="live-map"
        className="relative select-none"
        style={{
          // o maior tamanho que cabe no contêiner sem distorcer; o mar em volta já ocupa o resto da tela
          width: `min(100cqw, 100cqh * ${MAP_WIDTH / WORLD_GRID.rows})`,
          aspectRatio: `${MAP_WIDTH} / ${WORLD_GRID.rows}`,
        }}
      >
        {spotlight && focus && (
          <TooltipProvider>
            {/* key por transação: cada destaque abre com a animação de entrada */}
            <Tooltip key={spotlight.id} open>
              <TooltipTrigger asChild>
                <span
                  aria-hidden
                  className="pointer-events-none absolute size-0"
                  style={{ left: `${(focus.x / MAP_WIDTH) * 100}%`, top: `${(focus.y / WORLD_GRID.rows) * 100}%` }}
                />
              </TooltipTrigger>
              {/* vidro líquido: bem translúcido, desfoque e saturação do que está atrás, reflexo na borda de cima e
                  contorno fino; sem a seta sólida, que não combina com o vidro */}
              <TooltipContent
                side="top"
                sideOffset={12}
                // z-[5]: acima do mapa, abaixo do bloco do total processado (z-10) e do header (o Radix copia esse
                // z-index para o wrapper do portal). A seta some com !important: o Radix põe display: block inline nela.
                className="pointer-events-none z-[5] rounded-2xl border border-foreground/15 bg-background/30 px-3.5 py-2.5 text-foreground shadow-[inset_0_1px_0_0_color-mix(in_oklch,var(--foreground)_22%,transparent),inset_0_-1px_0_0_color-mix(in_oklch,var(--foreground)_6%,transparent),0_10px_30px_-10px_color-mix(in_oklch,var(--background)_70%,black)] backdrop-blur-xl backdrop-saturate-150 [&>span>svg]:hidden!"
              >
                {spotlightContent}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
    </div>
  );
}
