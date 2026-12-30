import { LAND_FINE, LAND_FINE_ROWS, WORLD_GRID } from "@/lib/world-dots";

// Geometria do mapa-múndi da home: projeção Natural Earth (as mesmas fórmulas do d3 `geoNaturalEarth1Raw` usadas para
// gerar `world-dots.ts`) e a grade do mapa, onde uma unidade é uma célula.

/** Largura do mapa em células (meia célula a mais de folga, como a grade original de linhas deslocadas). */
export const MAP_WIDTH = WORLD_GRID.cols + 0.5;

/** Lat/lng (graus) → coordenadas da grade do mapa. */
export function projectToGrid(lat: number, lng: number) {
  const lambda = (lng * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180;
  const phi2 = phi * phi;
  const phi4 = phi2 * phi2;
  const x = lambda * (0.8707 - 0.131979 * phi2 + phi4 * (-0.013791 + phi4 * (0.003971 * phi2 - 0.001529 * phi4)));
  const y = phi * (1.007226 + phi2 * (0.015085 + phi4 * (-0.044475 + 0.028874 * phi2 - 0.005916 * phi4)));
  return { x: (x + WORLD_GRID.xMax) / WORLD_GRID.step, y: (WORLD_GRID.yTop - y) / WORLD_GRID.step };
}

/**
 * O ponto (linha, coluna) da grade fina é terra? A grade fina tem passo `LAND_FINE.step` e não desloca as linhas ímpares:
 * o ponto (r, c) fica em ((c + 0,5) · passo, (r + 0,5) · passo) da grade do mapa. Fora dela é sempre mar.
 */
export function isLandFine(row: number, col: number) {
  if (row < 0 || row >= LAND_FINE.rows || col < 0 || col >= LAND_FINE.cols) return false;
  return ((parseInt(LAND_FINE_ROWS[row][col >> 2], 16) >> (3 - (col & 3))) & 1) === 1;
}
