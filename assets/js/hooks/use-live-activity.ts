import { useEffect, useRef, useState } from "react";

import { mockLiveBatch, type LiveEvent } from "@/lib/live-activity";

// Por enquanto mockado: ponto de partida do contador da home (centavos e quantidade de transações do dia).
const MOCK_START_TOTAL = 4_839_210_537;
const MOCK_START_COUNT = 182_340;

/** Janela usada para a taxa por segundo e para o brilho das regiões (ms). */
const RATE_WINDOW = 10_000;
/** De quanto em quanto tempo as taxas por segundo são recalculadas (ms). */
const COMMIT_MS = 2_500;
/**
 * Constante de tempo com que os números exibidos perseguem os reais (ms): longa o bastante para os lotes de 100 ms e
 * os blocos das taxas virarem um fluxo contínuo nas rodas, curta o bastante para nada ficar para trás.
 */
const TOTAL_LAG_MS = 1_200;
/** Quanto tempo cada transação fica em destaque no tooltip do mapa (ms). */
const SPOTLIGHT_DURATION = 2_600;

export type LiveActivity = {
  /** Total processado em fluxo contínuo (centavos, com fração: as rodas de dígitos giram com ela). */
  total: number;
  /** Quantidade de transações hoje, em fluxo contínuo (com fração). */
  count: number;
  /** Transações por segundo na janela recente, por tipo, deslizando até o último cálculo. */
  perSecond: { charge: number; payout: number };
  /** Intensidade 0..1 por região: volume recente relativo à região mais movimentada. */
  heat: Record<string, number>;
  /** Transação mostrada no tooltip do mapa, enquanto estiver em destaque. */
  spotlight: LiveEvent | null;
};

/**
 * Atividade ao vivo da home: total processado, taxa por segundo, calor de cada região e a transação em destaque.
 * Por enquanto as transações são mockadas no navegador; a ideia é trocar a origem por um canal do servidor.
 */
export function useLiveActivity(): LiveActivity {
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [spotlight, setSpotlight] = useState<LiveEvent | null>(null);
  const [frame, setFrame] = useState({
    now: Date.now(),
    total: MOCK_START_TOTAL,
    count: MOCK_START_COUNT,
    perSecond: { charge: 0, payout: 0 },
  });
  const target = useRef({ total: MOCK_START_TOTAL, count: MOCK_START_COUNT });
  // taxas por segundo do último bloco, em décimos (o que a tela mostra com uma casa decimal)
  const rates = useRef({ charge: 0, payout: 0 });
  const recent = useRef<LiveEvent[]>([]);
  const startedAt = useRef(Date.now());

  // no momento, mockado: um lote de transações a cada 100 ms (~30 recebimentos/s e ~10 pagamentos/s)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const at = Date.now();
      const batch = mockLiveBatch(at, 100);
      if (batch.length === 0) return;
      target.current.total += batch.reduce((sum, event) => sum + event.amount, 0);
      target.current.count += batch.length;
      recent.current = [...batch, ...recent.current.filter((e) => at - e.at < RATE_WINDOW)];
      setEvents(recent.current);
      // o tooltip troca no máximo uma vez por destaque, senão vira um pisca-pisca; sorteado no lote, que vem com os
      // recebimentos antes dos pagamentos
      const pick = batch[Math.floor(Math.random() * batch.length)];
      setSpotlight((current) => (!current || at - current.at >= SPOTLIGHT_DURATION ? pick : current));
    }, 100);
    return () => clearInterval(timer);
  }, []);

  // as taxas são recalculadas em blocos, não a cada transação
  useEffect(() => {
    const timer = window.setInterval(() => {
      const at = Date.now();
      // logo ao abrir a janela ainda não encheu: divide pelo tempo decorrido (mínimo 1 s) para não começar zerada
      const seconds = Math.min(RATE_WINDOW, Math.max(1_000, at - startedAt.current)) / 1000;
      const perSecond = { charge: 0, payout: 0 };
      for (const event of recent.current) if (at - event.at <= RATE_WINDOW) perSecond[event.kind] += 1 / seconds;
      rates.current = { charge: Math.round(perSecond.charge * 10) / 10, payout: Math.round(perSecond.payout * 10) / 10 };
    }, COMMIT_MS);
    return () => clearInterval(timer);
  }, []);

  // um quadro por repaint: total, quantidade e taxas exibidos correm atrás dos valores reais sem parar (fluxo
  // contínuo, como um hodômetro) e o relógio do brilho das regiões e do fim do destaque anda
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const shown = { total: MOCK_START_TOTAL, count: MOCK_START_COUNT, charge: 0, payout: 0 };
    const tick = (time: number) => {
      const k = 1 - Math.exp(-(time - last) / TOTAL_LAG_MS);
      last = time;
      shown.total += (target.current.total - shown.total) * k;
      shown.count += (target.current.count - shown.count) * k;
      shown.charge += (rates.current.charge - shown.charge) * k;
      shown.payout += (rates.current.payout - shown.payout) * k;
      setFrame({
        now: Date.now(),
        total: shown.total,
        count: shown.count,
        perSecond: { charge: shown.charge, payout: shown.payout },
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // brilho das regiões: volume recente pesa mais; o efeito some linearmente na janela
  const volume: Record<string, number> = {};
  for (const event of events) {
    const age = frame.now - event.at;
    if (age < 0 || age > RATE_WINDOW) continue;
    volume[event.region] = (volume[event.region] ?? 0) + event.amount * (1 - age / RATE_WINDOW);
  }
  // intensidade relativa à região de maior volume, para não saturar com dezenas de transações por segundo
  const peak = Math.max(1, ...Object.values(volume));
  const heat: Record<string, number> = {};
  for (const [region, value] of Object.entries(volume)) heat[region] = value / peak;

  return {
    total: frame.total,
    count: frame.count,
    perSecond: frame.perSecond,
    heat,
    spotlight: spotlight && frame.now - spotlight.at < SPOTLIGHT_DURATION ? spotlight : null,
  };
}
