import type { ContinentId } from "@/lib/continents";

/** Linhas de fronteira de um continente na grade do mapa: cada linha é uma polilinha [x0, y0, x1, y1, ...]. */
export type ContinentBorders = { countries: number[][]; states: number[][] };

// Um import explícito por arquivo: o esbuild só separa em chunks os imports dinâmicos com caminho literal.
const LOADERS: Record<ContinentId, () => Promise<ContinentBorders>> = {
  southAmerica: () => import("./south-america").then((m) => m.BORDERS),
  northAmerica: () => import("./north-america").then((m) => m.BORDERS),
  europe: () => import("./europe").then((m) => m.BORDERS),
  africa: () => import("./africa").then((m) => m.BORDERS),
  asia: () => import("./asia").then((m) => m.BORDERS),
  oceania: () => import("./oceania").then((m) => m.BORDERS),
};

/** Carrega as fronteiras de um continente sob demanda (um arquivo por continente, só no primeiro zoom nele). */
export function loadBorders(continent: ContinentId): Promise<ContinentBorders> {
  return LOADERS[continent]();
}
