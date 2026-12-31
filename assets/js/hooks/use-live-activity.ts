import { useEffect, useState, useSyncExternalStore } from "react";

import { onFrame } from "@/lib/frame-loop";
import { mockLiveBatch } from "@/lib/live-activity";
import { LiveStore, type GatewayMetrics, type HourlyVolume } from "@/lib/live-store";

// Por enquanto mockado: ponto de partida do contador da home (centavos e quantidade de transações do dia).
const MOCK_START_TOTAL = 4_839_210_537;
const MOCK_START_COUNT = 182_340;
// Por enquanto mockado: métricas de saúde do gateway no começo (pontos-base = centésimos de %, décimos de segundo).
const MOCK_START_METRICS: GatewayMetrics = {
  approval: 9874,
  confirmationTenths: 18,
  avgTicket: 0,
  peakTps: 61,
  uptime: 9999,
  webhooks: 9921,
  latencyP95: 184,
  activeClients: 1_284,
};
/** De quanto em quanto tempo chega um lote de transações do mock e se fecha um bloco de taxas/gráfico (ms). */
const MOCK_BATCH_MS = 100;
const COMMIT_MS = 2_500;

/**
 * Por enquanto mockado: volume das horas já passadas de hoje, com a curva típica de um dia (madrugada baixa, pico à
 * tarde e outro à noite) e um pouco de ruído, escalado para somar o total inicial.
 */
function mockHourly(now: Date, total: number) {
  const current = now.getHours() + now.getMinutes() / 60;
  const weights = Array.from({ length: 24 }, (_, h) => {
    if (h > current) return 0;
    const shape = 0.15 + 0.85 * Math.exp(-(((h - 14) / 5) ** 2)) + 0.35 * Math.exp(-(((h - 20) / 2.5) ** 2));
    // a hora atual só conta a parte que já passou
    const elapsed = Math.min(1, current - h);
    return shape * (0.9 + Math.random() * 0.2) * elapsed;
  });
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  return weights.map((w) => Math.round((w / sum) * total));
}

/** Passeio aleatório limitado: as métricas mockadas oscilam devagar em volta de um valor. */
function drift(value: number, step: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(value + (Math.random() * 2 - 1) * step)));
}

/**
 * Por enquanto mockado: alimenta a store como o canal do servidor fará (lotes de transações, métricas e blocos).
 * Devolve a função que para.
 */
function startMockFeed(store: LiveStore) {
  const batches = window.setInterval(() => store.ingest(mockLiveBatch(Date.now(), MOCK_BATCH_MS)), MOCK_BATCH_MS);
  const commits = window.setInterval(() => {
    const m = store.shown.metrics;
    store.setMetrics({
      approval: drift(m.approval, 6, 9780, 9940),
      confirmationTenths: drift(m.confirmationTenths, 1, 12, 26),
      uptime: Math.random() < 0.9 ? 9999 : 9998,
      webhooks: drift(m.webhooks, 4, 9860, 9970),
      latencyP95: drift(m.latencyP95, 6, 140, 260),
      // só cresce ao longo do dia: de vez em quando entra mais um cliente
      activeClients: Math.round(m.activeClients) + (Math.random() < 0.3 ? 1 : 0),
    });
    store.commit();
  }, COMMIT_MS);
  return () => {
    clearInterval(batches);
    clearInterval(commits);
  };
}

export type LiveActivity = {
  /** Estado ao vivo fora do React: quem desenha lê `store.shown` e `store.heat` a cada quadro, sem re-render; o mapa
   *  assina os fluxos ele mesmo. */
  store: LiveStore;
  /** Volume por hora de hoje (24 pontos); só muda a cada bloco: seguro para memo. */
  hourly: HourlyVolume[];
};

/**
 * Atividade ao vivo da home. A store avança no relógio único (`frame-loop`) e a página só re-renderiza quando o gráfico
 * do dia muda. Por enquanto o mock alimenta a store; o canal real do servidor substitui `startMockFeed` chamando
 * `store.ingest`, `store.setMetrics` e `store.commit`.
 */
export function useLiveActivity(): LiveActivity {
  const [store] = useState(
    () => new LiveStore({ total: MOCK_START_TOTAL, count: MOCK_START_COUNT, metrics: MOCK_START_METRICS, volumes: mockHourly(new Date(), MOCK_START_TOTAL) }),
  );
  useEffect(() => startMockFeed(store), [store]);
  useEffect(() => onFrame("update", (_now, dt) => store.advance(dt)), [store]);
  const hourly = useSyncExternalStore(store.subscribe, () => store.hourly);
  return { store, hourly };
}
