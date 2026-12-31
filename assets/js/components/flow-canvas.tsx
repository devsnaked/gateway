import { useEffect, useRef, type RefObject } from "react";

import { waveField, waveOffset, type MapView } from "@/components/world-canvas";
import { onFrame } from "@/lib/frame-loop";
import { FLOW_DURATION, FLOW_STEPS, type LiveFlow } from "@/lib/live-activity";
import type { GridPoint } from "@/lib/partners";

/** Curvatura (fração da distância) do traço cidade ↔ cliente e do arco cliente ↔ servidor. */
const HOP_BEND = 0.12;
const ARC_BEND = 0.32;
/** Duração dos anéis que pulsam no cliente, no servidor e na cidade quando a partícula chega (ms). */
const RING_MS = 650;
/** A partícula aparece nos primeiros ms do primeiro trecho. */
const DOT_BIRTH_MS = 150;
/** Tamanhos em células do mapa (sem o zoom: ficam iguais na tela): núcleo e halo da partícula e o raio dos anéis. */
const DOT_CORE = 0.26;
const DOT_HALO = 0.6;
const RING_FROM = 0.3;
const RING_GROW = 1.8;

/** Início (ms desde o começo do fluxo) de cada etapa de `FLOW_STEPS`. */
export const FLOW_AT = (() => {
  let at = 0;
  const starts = {} as Record<keyof typeof FLOW_STEPS, number>;
  for (const [step, ms] of Object.entries(FLOW_STEPS) as [keyof typeof FLOW_STEPS, number][]) {
    starts[step] = at;
    at += ms;
  }
  return starts;
})();

export const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Progresso 0..1 da etapa `step` no instante `elapsed`. */
export const flowProgress = (elapsed: number, step: keyof typeof FLOW_STEPS) => clamp((elapsed - FLOW_AT[step]) / FLOW_STEPS[step]);

/** Um fluxo em andamento: a transação, a cidade de origem, o cliente e o servidor (grade do mapa). */
export type ActiveFlow = { flow: LiveFlow; from: GridPoint; client: GridPoint; server: GridPoint };

type Point = { x: number; y: number };
/** Curva quadrática: começo, controle e fim (px de tela). */
type Quad = [Point, Point, Point];

/** Controle de uma curva de `a` até `b` arqueada para cima em `bend` da distância (a volta desenha a mesma curva). */
function quad(a: Point, b: Point, bend: number): Quad | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return null;
  // normal do segmento virada para cima (y da tela cresce para baixo)
  let nx = -dy / length;
  let ny = dx / length;
  if (ny > 0) [nx, ny] = [-nx, -ny];
  return [a, { x: (a.x + b.x) / 2 + nx * length * bend, y: (a.y + b.y) / 2 + ny * length * bend }, b];
}

/** Ponto da curva em `t` (0..1). */
function at([p0, p1, p2]: Quad, t: number): Point {
  const u = 1 - t;
  return { x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y };
}

/** Traça o pedaço da curva entre `t0` e `t1` (de Casteljau: o pedaço de uma quadrática ainda é uma quadrática). */
function strokePart(ctx: CanvasRenderingContext2D, curve: Quad, t0: number, t1: number) {
  if (t1 <= t0) return;
  const [, p1, p2] = curve;
  const start = at(curve, t0);
  const end = at(curve, t1);
  // corta em t0 (fica [t0, 1], com controle entre p1 e p2) e corta de novo no fim: o controle fica entre o início e ele
  const lerp = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const control = lerp(start, lerp(p1, p2, t0), (t1 - t0) / (1 - t0 || 1));
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
  ctx.stroke();
}

type FlowCanvasProps = {
  /** Fluxos em andamento (lidos a cada quadro). */
  flows: RefObject<ActiveFlow[]>;
  /** Quando cada fluxo começou (relógio do quadro), compartilhado com os tooltips. */
  starts: Map<number, number>;
  /** Posição atual do mapa (escala e translação do zoom). */
  view: MapView;
};

/**
 * Traços, partículas e anéis de todos os fluxos num único canvas 2D sobre o mapa, em px de tela: a requisição (cor da
 * marca) sai da cidade até o cliente e dele, num arco, até o servidor, que pulsa; a resposta (verde se deu certo,
 * vermelha se falhou) volta pelo mesmo caminho até a cidade. Cada trecho se desenha atrás da partícula, as pontas
 * balançam com as ondas e o tamanho na tela não muda com o zoom. Um desenho por quadro no relógio único, sem DOM por
 * fluxo (nada de SVG para o navegador repintar).
 */
export function FlowCanvas({ flows, starts, view }: FlowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    // cores dos tokens, relidas uma vez por segundo (o tema muda raramente)
    const colors = { primary: "", positive: "", negative: "", at: -Infinity };
    const stop = onFrame("write", (now) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const list = flows.current;
      if (!list?.length || !waveField.cell) return;
      if (now - colors.at > 1000) {
        const root = getComputedStyle(document.documentElement);
        colors.primary = root.getPropertyValue("--primary").trim();
        colors.positive = root.getPropertyValue("--positive").trim();
        colors.negative = root.getPropertyValue("--negative").trim();
        colors.at = now;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      const cell = waveField.cell;
      // ponto da grade → px de tela: layout base, onda e zoom (a mesma conta do shader)
      const screen = (p: GridPoint): Point => ({
        x: view.left + (p.x * cell) * view.scale,
        y: view.top + (p.y * cell + waveOffset(p, now)) * view.scale,
      });

      for (const { flow, from, client, server } of list) {
        const start = starts.get(flow.id);
        if (start === undefined) continue;
        const elapsed = now - start;
        if (elapsed < 0 || elapsed > FLOW_DURATION) continue;
        const [a, b, c] = [screen(from), screen(client), screen(server)];
        const hop = quad(a, b, HOP_BEND);
        const arc = quad(b, c, ARC_BEND);
        const response = flow.status === "succeeded" ? colors.positive : colors.negative;
        const toClient = easeInOut(flowProgress(elapsed, "toClient"));
        const toServer = easeInOut(flowProgress(elapsed, "toServer"));
        const backToClient = easeInOut(flowProgress(elapsed, "backToClient"));
        const backToUser = easeInOut(flowProgress(elapsed, "backToUser"));
        ctx.globalAlpha = 1 - easeOut(flowProgress(elapsed, "fade"));

        // ida (requisição, cor da marca) e volta (resposta, cor do resultado) pelo mesmo caminho
        ctx.strokeStyle = colors.primary;
        if (hop) {
          ctx.lineWidth = 1;
          ctx.globalAlpha *= 0.45;
          strokePart(ctx, hop, 0, toClient);
          ctx.globalAlpha /= 0.45;
        }
        if (arc) {
          ctx.lineWidth = 1.25;
          ctx.globalAlpha *= 0.55;
          strokePart(ctx, arc, 0, toServer);
          ctx.globalAlpha /= 0.55;
        }
        ctx.strokeStyle = response;
        ctx.globalAlpha *= 0.75;
        if (arc) {
          ctx.lineWidth = 1.25;
          strokePart(ctx, arc, 1 - backToClient, 1);
        }
        if (hop) {
          ctx.lineWidth = 1;
          strokePart(ctx, hop, 1 - backToUser, 1);
        }
        ctx.globalAlpha /= 0.75;

        // anéis: cliente quando a requisição chega, servidor processando, cidade quando a resposta volta
        const ring = (point: Point, since: number, color: string) => {
          if (since <= 0 || since >= RING_MS) return;
          const t = since / RING_MS;
          const alpha = ctx.globalAlpha;
          ctx.globalAlpha = alpha * (1 - t);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(point.x, point.y, (RING_FROM + easeOut(t) * RING_GROW) * cell, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = alpha;
        };
        ring(b, elapsed - FLOW_AT.toServer, colors.primary);
        ring(c, elapsed - FLOW_AT.processing, colors.primary);
        ring(a, elapsed - FLOW_AT.result, response);

        // partícula: sai da cidade, percorre ida e volta e se apaga quando a resposta chega
        if (elapsed >= FLOW_AT.toClient && elapsed < FLOW_AT.result) {
          let point = a;
          if (toClient < 1) point = hop ? at(hop, toClient) : b;
          else if (toServer < 1) point = arc ? at(arc, toServer) : c;
          else if (backToClient < 1) point = arc ? at(arc, 1 - backToClient) : b;
          else point = hop ? at(hop, 1 - backToUser) : a;
          const born = clamp((elapsed - FLOW_AT.toClient) / DOT_BIRTH_MS);
          const scale = 0.5 + 0.5 * born;
          const alpha = ctx.globalAlpha * born;
          ctx.fillStyle = elapsed >= FLOW_AT.backToClient ? response : colors.primary;
          ctx.globalAlpha = alpha * 0.18;
          ctx.beginPath();
          ctx.arc(point.x, point.y, DOT_HALO * cell * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(point.x, point.y, DOT_CORE * cell * scale, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    });

    return () => {
      stop();
      observer.disconnect();
    };
  }, [flows, starts, view]);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full" />;
}
