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
 * Coordenadas da grade do mapa → lat/lng (graus): a inversa de `projectToGrid` (a latitude sai de y pelo método de
 * Newton, como no d3 `geoNaturalEarth1Raw.invert`; a longitude sai de x dividindo pelo fator da latitude). Leva os
 * dados desenhados na grade (fronteiras) para o globo.
 */
export function gridToLatLng(gx: number, gy: number) {
  const x = gx * WORLD_GRID.step - WORLD_GRID.xMax;
  const y = WORLD_GRID.yTop - gy * WORLD_GRID.step;
  let phi = y;
  for (let i = 0; i < 25; i++) {
    const phi2 = phi * phi;
    const phi4 = phi2 * phi2;
    const f = phi * (1.007226 + phi2 * (0.015085 + phi4 * (-0.044475 + 0.028874 * phi2 - 0.005916 * phi4))) - y;
    const df = 1.007226 + phi2 * (3 * 0.015085 + phi4 * (7 * -0.044475 + 9 * 0.028874 * phi2 - 11 * 0.005916 * phi4));
    const delta = f / df;
    phi -= delta;
    if (Math.abs(delta) < 1e-9) break;
  }
  const phi2 = phi * phi;
  const phi4 = phi2 * phi2;
  const lambda = x / (0.8707 - 0.131979 * phi2 + phi4 * (-0.013791 + phi4 * (0.003971 * phi2 - 0.001529 * phi4)));
  return { lat: (phi * 180) / Math.PI, lng: (lambda * 180) / Math.PI };
}

/**
 * O ponto (linha, coluna) da grade fina é terra? A grade fina tem passo `LAND_FINE.step` e não desloca as linhas ímpares:
 * o ponto (r, c) fica em ((c + 0,5) · passo, (r + 0,5) · passo) da grade do mapa. Fora dela é sempre mar.
 */
export function isLandFine(row: number, col: number) {
  if (row < 0 || row >= LAND_FINE.rows || col < 0 || col >= LAND_FINE.cols) return false;
  return ((parseInt(LAND_FINE_ROWS[row][col >> 2], 16) >> (3 - (col & 3))) & 1) === 1;
}
