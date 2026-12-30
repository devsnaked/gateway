import { useRef } from "react";

// Mecânica de hodômetro compartilhada pelas rodas de dígitos em HTML (`RollingNumber`) e em canvas (`CylinderNumber`).

/** Velocidade máxima de uma roda na tela (dígitos por segundo): acima disso ela gira num loop contínuo e legível. */
const MAX_DIGITS_PER_SECOND = 18;
/** Constante de tempo da aproximação da roda ao dígito certo (s): assenta suave, sem passar do ponto. */
const SETTLE_SECONDS = 0.12;

/**
 * Posição real (0..10, fracionária) de cada roda, da direita (k = 0) para a esquerda: a primeira gira com o valor e
 * cada roda à esquerda só anda enquanto a de baixo passa entre o 9 e o 0 (vai-um mecânico, nos dois sentidos).
 */
function carryPositions(value: number, wheels: number) {
  const positions: number[] = [];
  for (let k = 0; k < wheels; k++) {
    if (k === 0) positions.push(((value % 10) + 10) % 10);
    else positions.push((Math.floor(value / 10 ** k) % 10) + Math.max(0, positions[k - 1] - 9));
  }
  return positions;
}

/**
 * Posição desenhada de cada roda e a velocidade do valor (unidades por segundo, com sinal, suavizada). Cada roda
 * persegue a posição real com velocidade limitada e aproximação suave, sempre no sentido em que o valor anda: rodas
 * rápidas demais para a tela (centavos com muito volume) giram num loop contínuo em vez de saltar de dígito em dígito
 * a cada quadro, e assentam no dígito certo quando o valor desacelera.
 */
export function useOdometer(value: number, wheels: number) {
  const state = useRef({ value, time: performance.now(), speed: 0, positions: [] as number[] });
  const now = performance.now();
  const dt = Math.min(0.25, (now - state.current.time) / 1000);
  if (dt > 0) {
    const instant = (value - state.current.value) / dt;
    state.current.speed += (instant - state.current.speed) * Math.min(1, dt * 4);
  }
  const { speed } = state.current;
  const targets = carryPositions(value, wheels);
  const positions = targets.map((target, k) => {
    const current = state.current.positions[k];
    if (current === undefined || dt <= 0) return current ?? target;
    let delta = target - current;
    const shortest = ((((delta + 5) % 10) + 10) % 10) - 5;
    if (Math.abs(shortest) < 0.002) return target;
    // perto do alvo, o caminho curto; longe, o sentido em que o valor anda (nunca volta para trás num valor que cresce)
    if (Math.abs(shortest) < 0.5) delta = shortest;
    else delta = speed >= 0 ? ((delta % 10) + 10) % 10 : (((delta % 10) + 10) % 10) - 10;
    const eased = delta * (1 - Math.exp(-dt / SETTLE_SECONDS));
    const capped = Math.sign(eased) * Math.min(Math.abs(eased), MAX_DIGITS_PER_SECOND * dt);
    return ((((current + capped) % 10) + 10) % 10);
  });
  state.current = { value, time: now, speed, positions };
  return { positions, speed };
}
