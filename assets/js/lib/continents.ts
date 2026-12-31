import type { GridPoint } from "@/lib/partners";
import { MAP_WIDTH, projectToGrid } from "@/lib/world-map";

/** Continente que o mapa da home aproxima ao clique. */
export type ContinentId = "southAmerica" | "northAmerica" | "europe" | "africa" | "asia" | "oceania";

/**
 * Caixa de cada continente em lat/lng (graus) e de que lado da tela o mapa aproximado fica (o painel do total vai para o
 * outro). A ordem decide quem ganha onde as caixas se sobrepõem (Europa antes de África e Ásia).
 */
const CONTINENTS: { id: ContinentId; south: number; north: number; west: number; east: number; side: "left" | "right" }[] = [
  { id: "europe", south: 35, north: 71, west: -25, east: 45, side: "left" },
  { id: "africa", south: -35, north: 37, west: -18, east: 52, side: "left" },
  { id: "southAmerica", south: -56, north: 13, west: -82, east: -34, side: "left" },
  { id: "northAmerica", south: 7, north: 72, west: -168, east: -52, side: "left" },
  { id: "asia", south: -10, north: 77, west: 45, east: 180, side: "right" },
  { id: "oceania", south: -48, north: -10, west: 110, east: 180, side: "right" },
];

/** Caixa de cada continente na grade do mapa: a projeção curva os meridianos, então a borda é amostrada. */
const CONTINENT_BOXES = CONTINENTS.map((continent) => {
  const points: GridPoint[] = [];
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 8; j++) {
      const lat = continent.south + ((continent.north - continent.south) * i) / 8;
      const lng = continent.west + ((continent.east - continent.west) * j) / 8;
      points.push(projectToGrid(lat, lng));
    }
  }
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { ...continent, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
});

/** Os continentes na ordem da lista (o índice + 1 identifica o continente de cada ponto da terra no canvas). */
export const CONTINENT_IDS = CONTINENT_BOXES.map((box) => box.id);

/** Continente sob um ponto da grade (o primeiro da lista cuja caixa o contém), ou null no meio do oceano. */
export function continentAt({ x, y }: GridPoint): ContinentId | null {
  return CONTINENT_BOXES.find((box) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1)?.id ?? null;
}

/** De que lado da tela o mapa fica com o continente aproximado (o painel do total vai para o outro). */
export function continentSide(id: ContinentId) {
  return CONTINENT_BOXES.find((box) => box.id === id)!.side;
}

/** Centro da caixa do continente em lat/lng (graus): para onde o globo gira quando ele é tocado. */
export function continentCenter(id: ContinentId) {
  const box = CONTINENTS.find((continent) => continent.id === id)!;
  return { lat: (box.south + box.north) / 2, lng: (box.west + box.east) / 2 };
}

/** Fração da tela que o continente aproximado ocupa no máximo (largura e altura) e os limites da escala. */
const FIT = { width: 0.5, height: 0.78 };
const MIN_SCALE = 1.4;
const MAX_SCALE = 3.5;
/** Onde fica o centro do continente aproximado, em fração da largura da tela, conforme o lado dele. */
const TARGET_X = { left: 0.27, right: 0.73 };

/**
 * Escala e translação (px, `transform-origin` no canto do contêiner do mapa) para aproximar `id`: o continente cabe
 * em metade da tela, centrado no lado dele. A translação fica presa para o mapa (e o mar) sempre cobrir a tela; nos
 * continentes da borda o centro desliza um pouco para dentro.
 * `view` é o tamanho da área do canvas; `origin` e `width` são a posição e a largura do contêiner do mapa nela, sem
 * transformação.
 */
export function continentTransform(
  id: ContinentId,
  view: { width: number; height: number },
  origin: { x: number; y: number },
  width: number,
) {
  const box = CONTINENT_BOXES.find((b) => b.id === id)!;
  const cell = width / MAP_WIDTH;
  const fit = Math.min((FIT.width * view.width) / ((box.x1 - box.x0) * cell), (FIT.height * view.height) / ((box.y1 - box.y0) * cell));
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, fit));
  const center = { x: origin.x + ((box.x0 + box.x1) / 2) * cell, y: origin.y + ((box.y0 + box.y1) / 2) * cell };
  const target = { x: TARGET_X[box.side] * view.width, y: view.height / 2 };
  // p' = O + (p − O)·s + T: o centro vai para o alvo, sem descobrir nenhuma borda da tela (0 e W, 0 e H)
  const axis = (o: number, c: number, goal: number, size: number) => {
    const t = goal - o - (c - o) * scale;
    return Math.min(o * (scale - 1), Math.max((size - o) * (1 - scale), t));
  };
  return { scale, x: axis(origin.x, center.x, target.x, view.width), y: axis(origin.y, center.y, target.y, view.height) };
}
