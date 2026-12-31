import { FLOW_DURATION, FLOW_GAP_MS, farFromFlows, MAX_FLOWS, type LiveEvent, type LiveFlow } from "@/lib/live-activity";

/** Janela usada para a taxa por segundo, o ticket médio e o brilho das regiões (ms). */
const RATE_WINDOW = 10_000;
/**
 * Constante de tempo com que os números exibidos perseguem os reais (ms): longa o bastante para os lotes e os blocos
 * das taxas virarem um fluxo contínuo nas rodas, curta o bastante para nada ficar para trás.
 */
const TOTAL_LAG_MS = 1_200;

/** Métricas de saúde do gateway, em unidades inteiras para as rodas de dígitos (com fração enquanto animam). */
export type GatewayMetrics = {
  /** Cobranças pagas e pagamentos concluídos sobre o total, em pontos-base (9874 = 98,74%). */
  approval: number;
  /** Tempo médio de confirmação do Pix, em décimos de segundo. */
  confirmationTenths: number;
  /** Valor médio por transação na janela recente, em centavos. */
  avgTicket: number;
  /** Maior número de transações por segundo hoje. */
  peakTps: number;
  /** Disponibilidade da API nas últimas 24 h, em pontos-base. */
  uptime: number;
  /** Webhooks entregues na primeira tentativa, em pontos-base. */
  webhooks: number;
  /** Latência da API no percentil 95, em ms. */
  latencyP95: number;
  /** Clientes com transação hoje. */
  activeClients: number;
};

/**
 * Volume de uma hora do dia (centavos). A hora atual vem projetada pelo ritmo até agora (senão a curva despenca na ponta
 * só porque a hora ainda não terminou); `actual` guarda o valor real. Horas que ainda não chegaram ficam sem valor.
 */
export type HourlyVolume = { hour: number; volume: number | null; actual: number | null };

/** Estado inicial do dia (do servidor ao abrir a página; por enquanto, do mock). */
export type LiveStart = { total: number; count: number; metrics: GatewayMetrics; volumes: number[] };

function toHourly(volumes: number[], now: Date): HourlyVolume[] {
  const current = now.getHours();
  // fração da hora atual já passada (mínimo 5%, para o começo da hora não explodir a projeção)
  const elapsed = Math.max(0.05, (now.getMinutes() * 60 + now.getSeconds()) / 3600);
  return volumes.map((volume, hour) => {
    if (hour > current) return { hour, volume: null, actual: null };
    return { hour, volume: hour === current ? Math.round(volume / elapsed) : volume, actual: volume };
  });
}

/**
 * Estado ao vivo da home, fora do React. A origem dos dados (hoje o mock, depois um canal do servidor) só chama
 * `ingest` com as transações que chegam, `commit` de tempos em tempos e `setMetrics` com as métricas que vêm prontas.
 * `advance` roda uma vez por quadro no relógio único: os números exibidos (`shown`) perseguem os reais e o calor das
 * regiões é recalculado; quem desenha (cilindro, rodas, mapa) lê `shown`/`heat` direto, sem re-render. O React só
 * re-renderiza quando muda o que vira estrutura: os fluxos no mapa e o volume por hora (`subscribe`).
 */
export class LiveStore {
  /** O que a tela mostra agora (com fração enquanto as rodas giram). */
  readonly shown: { total: number; count: number; charge: number; payout: number; metrics: GatewayMetrics };
  /** Intensidade 0..1 por região: volume recente relativo à região mais movimentada (recalculada a cada quadro). */
  readonly heat: Record<string, number> = {};
  /** Transações com o fluxo da requisição em andamento no mapa, da mais antiga à mais nova (referência nova a cada mudança). */
  flows: LiveFlow[] = [];
  /** Volume por hora de hoje (24 pontos; referência nova a cada `commit`). */
  hourly: HourlyVolume[];

  private target: { total: number; count: number; charge: number; payout: number; metrics: GatewayMetrics };
  private volumes: number[];
  private recent: LiveEvent[] = [];
  private lastFlowAt = 0;
  private startedAt = Date.now();
  private listeners = new Set<() => void>();

  constructor(start: LiveStart) {
    this.target = { total: start.total, count: start.count, charge: 0, payout: 0, metrics: { ...start.metrics } };
    this.shown = { total: start.total, count: start.count, charge: 0, payout: 0, metrics: { ...start.metrics } };
    this.volumes = [...start.volumes];
    this.hourly = toHourly(this.volumes, new Date());
  }

  /** Inscreve um ouvinte das mudanças de `flows` e `hourly` (formato do `useSyncExternalStore`). */
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private notify() {
    for (const listener of this.listeners) listener();
  }

  /**
   * Transações que acabaram de chegar: só o que deu certo entra no volume processado (a quantidade conta todas as
   * tentativas). De tempos em tempos uma delas vira um fluxo no mapa, até `MAX_FLOWS` ao mesmo tempo e numa cidade que
   * ainda não tem fluxo; só abre tooltip longe dos tooltips abertos (senão se encavalam).
   */
  ingest(events: LiveEvent[], at = Date.now()) {
    if (events.length === 0) return;
    let amount = 0;
    for (const event of events) if (event.status === "succeeded") amount += event.amount;
    this.target.total += amount;
    this.target.count += events.length;
    this.volumes[new Date(at).getHours()] += amount;
    this.recent.push(...events);

    const active = this.flows.filter((flow) => at - flow.at < FLOW_DURATION);
    if (active.length < MAX_FLOWS && at - this.lastFlowAt >= FLOW_GAP_MS) {
      const candidates = events.filter((event) => !active.some((flow) => flow.region === event.region));
      if (candidates.length > 0) {
        this.lastFlowAt = at;
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        const tooltip = farFromFlows(
          pick,
          active.filter((flow) => flow.tooltip),
        );
        this.flows = [...active, { ...pick, at, tooltip }];
        this.notify();
      }
    }
  }

  /** Métricas que o servidor manda prontas (aprovação, latência…): as rodas passam a perseguir os novos valores. */
  setMetrics(metrics: Partial<GatewayMetrics>) {
    Object.assign(this.target.metrics, metrics);
  }

  /**
   * Fecha um bloco: taxas por segundo, ticket médio e pico na janela recente, e o gráfico do dia. Chamado de tempos em
   * tempos (não a cada transação), para as rodas e o gráfico mudarem em passos calmos.
   */
  commit(at = Date.now()) {
    this.recent = this.recent.filter((event) => at - event.at < RATE_WINDOW);
    // logo ao abrir a janela ainda não encheu: divide pelo tempo decorrido (mínimo 1 s) para não começar zerada
    const seconds = Math.min(RATE_WINDOW, Math.max(1_000, at - this.startedAt)) / 1000;
    const perSecond = { charge: 0, payout: 0 };
    let amount = 0;
    for (const event of this.recent) {
      perSecond[event.kind] += 1 / seconds;
      amount += event.amount;
    }
    this.target.charge = Math.round(perSecond.charge * 10) / 10;
    this.target.payout = Math.round(perSecond.payout * 10) / 10;
    const metrics = this.target.metrics;
    if (this.recent.length > 0) metrics.avgTicket = Math.round(amount / this.recent.length);
    metrics.peakTps = Math.max(metrics.peakTps, Math.round(perSecond.charge + perSecond.payout));
    this.hourly = toHourly(this.volumes, new Date(at));
    this.notify();
  }

  /** Um quadro: os números perseguem os alvos, o calor das regiões anda e os fluxos que terminaram saem. */
  advance(dt: number) {
    const k = 1 - Math.exp(-dt / TOTAL_LAG_MS);
    const { shown, target } = this;
    shown.total += (target.total - shown.total) * k;
    shown.count += (target.count - shown.count) * k;
    shown.charge += (target.charge - shown.charge) * k;
    shown.payout += (target.payout - shown.payout) * k;
    for (const key of Object.keys(shown.metrics) as (keyof GatewayMetrics)[]) {
      // o ticket médio começa em zero e salta para o primeiro valor, em vez de subir desde o zero
      if (key === "avgTicket" && shown.metrics.avgTicket === 0) shown.metrics.avgTicket = target.metrics.avgTicket;
      shown.metrics[key] += (target.metrics[key] - shown.metrics[key]) * k;
    }

    // brilho das regiões: volume recente pesa mais e some linearmente na janela; relativo à região de maior volume,
    // para não saturar com dezenas de transações por segundo
    const now = Date.now();
    for (const region in this.heat) this.heat[region] = 0;
    let peak = 1;
    for (const event of this.recent) {
      const age = now - event.at;
      if (age < 0 || age > RATE_WINDOW) continue;
      const value = (this.heat[event.region] ?? 0) + event.amount * (1 - age / RATE_WINDOW);
      this.heat[event.region] = value;
      if (value > peak) peak = value;
    }
    for (const region in this.heat) this.heat[region] /= peak;

    if (this.flows.some((flow) => now - flow.at >= FLOW_DURATION)) {
      this.flows = this.flows.filter((flow) => now - flow.at < FLOW_DURATION);
      this.notify();
    }
  }
}
