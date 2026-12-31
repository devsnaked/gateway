import { useEffect, useRef } from "react";

/**
 * Fases de um quadro, nesta ordem: `update` avança o estado (números, calor das regiões), `read` mede o DOM
 * (getBoundingClientRect e afins) e `write` escreve estilos e desenha. Separar leituras de escritas evita o layout
 * forçado a cada elemento (ler depois de escrever obriga o navegador a recalcular o layout no meio do quadro).
 */
export type FramePhase = "update" | "read" | "write";

/** Chamado uma vez por quadro: `now` é o relógio do `requestAnimationFrame` (ms) e `dt` o tempo desde o anterior. */
export type FrameCallback = (now: number, dt: number) => void;

const phases: Record<FramePhase, Set<FrameCallback>> = { update: new Set(), read: new Set(), write: new Set() };
let raf = 0;
let last = 0;

function tick(now: number) {
  // dt limitado: ao voltar de uma aba em segundo plano, nada salta de uma vez
  const dt = last ? Math.min(100, now - last) : 16;
  last = now;
  for (const phase of ["update", "read", "write"] as const) for (const callback of phases[phase]) callback(now, dt);
  raf = requestAnimationFrame(tick);
}

/**
 * Inscreve `callback` no relógio único da home (um só `requestAnimationFrame` para tudo: mapa, fluxos, números); o
 * relógio para quando ninguém está inscrito. Devolve a função que cancela a inscrição.
 */
export function onFrame(phase: FramePhase, callback: FrameCallback) {
  phases[phase].add(callback);
  if (!raf) raf = requestAnimationFrame(tick);
  return () => {
    phases[phase].delete(callback);
    if (Object.values(phases).every((set) => set.size === 0)) {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
    }
  };
}

/** `onFrame` como hook: a inscrição dura a vida do componente e sempre chama a versão mais nova do callback. */
export function useFrame(phase: FramePhase, callback: FrameCallback) {
  const latest = useRef(callback);
  latest.current = callback;
  useEffect(() => onFrame(phase, (now, dt) => latest.current(now, dt)), [phase]);
}
