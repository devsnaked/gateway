import { memo, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";

import { FlowCanvas, type ActiveFlow } from "@/components/flow-canvas";
import { PartnerMarkers } from "@/components/partner-markers";
import { RequestFlow } from "@/components/request-flow";
import { WaveAnchor } from "@/components/wave-anchor";
import { snapToLandMesh, waveOffset, WorldCanvas, type MapView } from "@/components/world-canvas";
import { continentAt, continentTransform, type ContinentId } from "@/lib/continents";
import { onFrame } from "@/lib/frame-loop";
import { LIVE_REGIONS, type LiveEvent } from "@/lib/live-activity";
import type { LiveStore } from "@/lib/live-store";
import { requestRoute, type GridPoint } from "@/lib/partners";
import { cn } from "@/lib/utils";
import { WORLD_GRID } from "@/lib/world-dots";
import { MAP_WIDTH, projectToGrid } from "@/lib/world-map";

// mesma posição encaixada em que o canvas acende a cidade: o tooltip e o traço saem de cima do ponto
const REGION_POINTS = LIVE_REGIONS.map((region) => ({ name: region.name, ...snapToLandMesh(projectToGrid(region.lat, region.lng)) }));
const REGION_BY_NAME: Record<string, (typeof REGION_POINTS)[number]> = Object.fromEntries(REGION_POINTS.map((point) => [point.name, point]));

/** Duração do zoom (ms); a curva é um ease-out forte: arranca rápido e assenta devagar. */
const ZOOM_MS = 900;
const easeOutQuart = (t: number) => 1 - (1 - t) ** 4;

/** Ponto na tela, em px do viewport. */
export type ScreenPoint = { x: number; y: number };

type LiveWorldMapProps = {
  /** Estado ao vivo: os fluxos (assinados aqui, sem re-render da página) e o calor das regiões (lido pelo canvas). */
  store: LiveStore;
  /** Conteúdo do tooltip de uma transação (já traduzido pela página): em processamento ou com o resultado. */
  renderTooltip: (event: LiveEvent, resolved: boolean) => ReactNode;
  /** Chamado quando a resposta de sucesso de um fluxo com tooltip volta à cidade, com a posição dela na tela. */
  onFlowEnd?: (event: LiveEvent, from: ScreenPoint) => void;
  /** Continente aproximado (null: o mundo inteiro) e o clique que pede outro (null no oceano). */
  zoom: ContinentId | null;
  onZoom: (continent: ContinentId | null) => void;
  label: string;
  className?: string;
  style?: CSSProperties;
};

/** Ponto da grade sob o cursor, pela posição atual do contêiner do mapa (com ou sem zoom). */
function gridPointAt(event: { clientX: number; clientY: number; currentTarget: HTMLElement }): GridPoint {
  const box = event.currentTarget.getBoundingClientRect();
  return { x: ((event.clientX - box.left) / box.width) * MAP_WIDTH, y: ((event.clientY - box.top) / box.height) * WORLD_GRID.rows };
}

/**
 * Mapa-múndi de pontos (Natural Earth) que ocupa o maior tamanho possível no contêiner sem distorcer, desenhado em
 * canvas com o mar animado: os pontos da malha em volta das cidades com volume recente acendem, e cada transação em
 * fluxo mostra o caminho da requisição à API (cidade → cliente → servidor e a resposta de volta). Pinos e tooltips
 * balançam com as mesmas ondas dos pontos. O continente sob o mouse acende; um clique o aproxima e desenha as
 * fronteiras; no oceano, volta ao mundo inteiro.
 *
 * Desempenho: tudo que anima roda no relógio único (`frame-loop`) e escreve direto no DOM/canvas. O zoom é animado em
 * JS, então a posição do mapa é calculada (não medida) a cada quadro; traços e partículas de todos os fluxos são um só
 * canvas; o React só re-renderiza este componente quando a lista de fluxos muda.
 */
export const LiveWorldMap = memo(function LiveWorldMap({ store, renderTooltip, onFlowEnd, zoom, onZoom, label, className, style }: LiveWorldMapProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const flows = useSyncExternalStore(store.subscribe, () => store.flows);
  // posição atual do mapa e continentes sob o mouse/aproximado: escrito pelo zoom, lido pelo canvas e pelos fluxos
  const [view] = useState<MapView>(() => ({ scale: 1, left: 0, top: 0, hover: null, zoom: null }));
  view.zoom = zoom;
  // tamanho da área do canvas e posição/largura do contêiner do mapa nela, sem transformação (base do zoom)
  const [geometry, setGeometry] = useState({ width: 0, height: 0, x: 0, y: 0, mapWidth: 0 });
  // rota e início de cada fluxo: sorteada uma vez por transação; o início é o primeiro quadro em que ele aparece
  const routes = useRef(new Map<number, ReturnType<typeof requestRoute>>());
  const [starts] = useState(() => new Map<number, number>());
  for (const id of routes.current.keys()) {
    if (flows.some((flow) => flow.id === id)) continue;
    routes.current.delete(id);
    starts.delete(id);
  }
  const active: ActiveFlow[] = flows.flatMap((flow) => {
    const from = REGION_BY_NAME[flow.region];
    if (!from) return [];
    if (!routes.current.has(flow.id)) routes.current.set(flow.id, requestRoute(from));
    const route = routes.current.get(flow.id)!;
    return [{ flow, from, client: route.client, server: route.server }];
  });
  const activeRef = useRef(active);
  activeRef.current = active;

  const transform =
    zoom && geometry.mapWidth > 0
      ? continentTransform(zoom, geometry, { x: geometry.x, y: geometry.y }, geometry.mapWidth)
      : { scale: 1, x: 0, y: 0 };
  const target = useRef(transform);
  target.current = transform;

  useEffect(() => {
    const root = rootRef.current;
    const map = mapRef.current;
    if (!root || !map) return;
    const base = { x: 0, y: 0 };
    const measure = () => {
      base.x = map.offsetLeft;
      base.y = map.offsetTop;
      setGeometry({ width: root.clientWidth, height: root.clientHeight, x: base.x, y: base.y, mapWidth: map.offsetWidth });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(map);
    measure();

    // zoom animado no relógio: a posição do mapa sai da conta (nada de medir o DOM a cada quadro)
    const tween = { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1, x: 0, y: 0 }, current: { scale: 1, x: 0, y: 0 }, start: -1 };
    const stopUpdate = onFrame("update", (now) => {
      const goal = target.current;
      if (goal.scale !== tween.to.scale || goal.x !== tween.to.x || goal.y !== tween.to.y) {
        tween.from = { ...tween.current };
        tween.to = { ...goal };
        tween.start = now;
      }
      const t = tween.start < 0 ? 1 : easeOutQuart(Math.min(1, (now - tween.start) / ZOOM_MS));
      const next = {
        scale: tween.from.scale + (tween.to.scale - tween.from.scale) * t,
        x: tween.from.x + (tween.to.x - tween.from.x) * t,
        y: tween.from.y + (tween.to.y - tween.from.y) * t,
      };
      // os fluxos que acabaram de aparecer começam neste quadro
      for (const { flow } of activeRef.current) if (!starts.has(flow.id)) starts.set(flow.id, now);
      view.scale = next.scale;
      view.left = base.x + next.x;
      view.top = base.y + next.y;
      if (next.scale === tween.current.scale && next.x === tween.current.x && next.y === tween.current.y && tween.start >= 0) return;
      tween.current = next;
      map.style.transform = `translate(${next.x}px, ${next.y}px) scale(${next.scale})`;
      map.style.setProperty("--zoom", String(next.scale));
    });
    // ondas: cada âncora (pinos, tooltips) sobe e desce com a mesma conta que o shader aplica aos pontos embaixo dela
    const stopWaves = onFrame("write", (now) => {
      for (const anchor of map.querySelectorAll<HTMLElement>("[data-wave]")) {
        anchor.style.transform = `translateY(${waveOffset({ x: Number(anchor.dataset.gx), y: Number(anchor.dataset.gy) }, now)}px)`;
      }
    });
    return () => {
      observer.disconnect();
      stopUpdate();
      stopWaves();
    };
  }, [view, starts]);

  // continente sob o mouse: acende no canvas e o cursor vira mão (sem re-render)
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const hover = continentAt(gridPointAt(event));
    if (hover === view.hover) return;
    view.hover = hover;
    event.currentTarget.style.cursor = hover && hover !== zoom ? "pointer" : "";
  };
  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    view.hover = null;
    event.currentTarget.style.cursor = "";
  };
  const handleClick = (event: MouseEvent<HTMLDivElement>) => onZoom(continentAt(gridPointAt(event)));

  // o canvas acende a cidade do fluxo com tooltip mais novo
  const spotlight = flows.filter((flow) => flow.tooltip).at(-1) ?? null;

  return (
    <div ref={rootRef} className={cn("flex size-full items-center justify-center [container-type:size]", className)} style={style}>
      <WorldCanvas mapRef={mapRef} heat={store.heat} spotlight={spotlight} view={view} />
      {/* traços e partículas de todos os fluxos, por baixo dos pinos e dos tooltips */}
      <FlowCanvas flows={activeRef} starts={starts} view={view} />
      <div
        ref={mapRef}
        role="img"
        aria-label={label}
        data-testid="live-map"
        className="relative select-none"
        onClick={handleClick}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          // o maior tamanho que cabe no contêiner sem distorcer; o mar em volta já ocupa o resto da tela
          width: `min(100cqw, 100cqh * ${MAP_WIDTH / WORLD_GRID.rows})`,
          aspectRatio: `${MAP_WIDTH} / ${WORLD_GRID.rows}`,
          // o transform e o --zoom são escritos pelo relógio durante o zoom; camada própria com escala de rasterização
          // fixa, para o navegador não re-rasterizar o mapa a cada quadro da animação
          transformOrigin: "0 0",
          willChange: "transform",
        }}
      >
        {active.map(({ flow, from }) => (
          <RequestFlow
            key={flow.id}
            event={flow}
            anchor={(props) => <WaveAnchor at={from} {...props} />}
            starts={starts}
            tooltip={flow.tooltip ? (resolved) => renderTooltip(flow, resolved) : undefined}
            onEnd={flow.tooltip ? onFlowEnd : undefined}
          />
        ))}
        <PartnerMarkers />
      </div>
    </div>
  );
});
