import { useEffect, useRef } from "react";

import { useFrame } from "@/lib/frame-loop";
import { Odometer } from "@/lib/odometer";
import { cn } from "@/lib/utils";

/** Ângulo entre dois dígitos vizinhos no tambor (10 dígitos por volta). */
const STEP = (2 * Math.PI) / 10;
/**
 * Raio do tambor, em fração do tamanho da fonte: grande o bastante para, parado, o vizinho ficar inteiro fora da
 * janela (só um dígito à vista); na virada, um sai por cima enquanto o próximo entra por baixo.
 */
const RADIUS = 1.4;
/** Altura da janela (e do canvas) em fração do tamanho da fonte: justa no algarismo. */
const WINDOW = 0.9;
/** Folga lateral de cada roda em volta do algarismo, em fração do tamanho da fonte. */
const WHEEL_PAD = 0.04;
/** Voltas por segundo a partir das quais a roda começa a esmaecer (gira rápido demais para ler os dígitos). */
const FADE_FROM = 1.5;
/** Moeda ("R$") em fração do tamanho da fonte, e o respiro entre ela e o primeiro algarismo. */
const PREFIX_SCALE = 0.4;
const PREFIX_GAP = 0.12;
/** Separadores (milhar, decimal) em fração do tamanho da fonte. */
const SEPARATOR_SCALE = 0.55;
/** Tempo (s) para o verde de um tambor que acabou de girar se apagar (constante de decaimento exponencial). */
const HEAT_FADE_SECONDS = 0.6;
/** De quanto em quanto tempo os estilos (fonte, cores do tema) são relidos e o texto acessível atualizado (ms). */
const STYLE_REFRESH_MS = 500;
const SR_REFRESH_MS = 1_000;

/** Passos da mistura entre a cor do número e a do dígito que está virando (cores pré-calculadas, sem string por quadro). */
const GLOW_STEPS = 32;

/** Cor CSS (inclusive oklch) → RGB 0..255, rasterizando um pixel. */
function toRgb(color: string): [number, number, number] {
  const probe = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  if (!probe) return [128, 128, 128];
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

/** `GLOW_STEPS` cores de `from` até `to`, misturadas em RGB. */
function tones(from: string, to: string) {
  const a = toRgb(from);
  const b = toRgb(to);
  return Array.from({ length: GLOW_STEPS }, (_, i) => {
    const t = i / (GLOW_STEPS - 1);
    return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * t)).join(" ")})`;
  });
}

/** Estilos e medidas do número, relidos de tempos em tempos (não a cada quadro). */
type Look = {
  key: string;
  size: number;
  font: string;
  prefixFont: string;
  separatorFont: string;
  color: string;
  muted: string;
  /** Cores do dígito que está virando, já misturadas com a cor do número em `GLOW_STEPS` passos (subindo e descendo). */
  upTones: string[];
  downTones: string[];
  pad: number;
  cell: number;
  ascent: number;
  centerShift: number;
  height: number;
  body: CanvasGradient;
  light: CanvasGradient;
  /** Larguras já medidas dos separadores e da moeda (medir exige trocar a fonte do contexto). */
  separatorWidths: Map<string, number>;
  prefix: { text: string; width: number; ascent: number } | null;
};

// canvas já transferido para fora da thread de estilo (a transferência só pode acontecer uma vez por elemento; o modo
// estrito do React monta os efeitos duas vezes)
const offscreens = new WeakMap<HTMLCanvasElement, OffscreenCanvas>();

type CylinderNumberProps = {
  /** Lê o valor contínuo nas unidades da última casa (ex.: centavos), com fração; chamado uma vez por quadro. */
  read: () => number;
  /** Formata o valor inteiro (moeda, milhar): os dígitos viram tambores e o resto fica parado. */
  format: (value: number) => string;
  className?: string;
};

/**
 * Número em tambores de contador mecânico desenhados em canvas: cada algarismo está num cilindro com volume (corpo com
 * brilho no meio e bordas escuras) e gira em perspectiva (o dígito que sai sobe e achata, o próximo entra por baixo),
 * escurecendo em direção ao fundo perto das bordas como a curvatura iluminada de frente; o dígito que está virando
 * fica na cor do sentido do valor. Fonte, tamanho e cores vêm do CSS do elemento; o texto fica num `sr-only`.
 *
 * Desempenho: desenha no relógio único (`frame-loop`) lendo o valor direto da origem, sem re-render, num
 * `OffscreenCanvas` (trocar a fonte de um canvas do documento força o recálculo de estilos da página, e o mapa escreve
 * estilos a cada quadro); a fonte troca só três vezes por quadro (moeda, separadores, dígitos) e as larguras ficam em
 * cache.
 */
export function CylinderNumber({ read, format, className }: CylinderNumberProps) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const srRef = useRef<HTMLSpanElement>(null);
  const offscreenRef = useRef<OffscreenCanvas | null>(null);
  const state = useRef({ odometer: new Odometer(), heat: [] as number[], previous: [] as number[], look: null as Look | null, lookAt: -Infinity, srAt: -Infinity, size: "" });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let offscreen = offscreens.get(canvas);
    if (!offscreen) {
      offscreen = canvas.transferControlToOffscreen();
      offscreens.set(canvas, offscreen);
    }
    offscreenRef.current = offscreen;
  }, []);

  useFrame("write", (now, dt) => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const offscreen = offscreenRef.current;
    const ctx = offscreen?.getContext("2d");
    if (!host || !canvas || !offscreen || !ctx) return;
    const s = state.current;
    const value = read();
    const text = format(Math.floor(value));

    if (now - s.srAt >= SR_REFRESH_MS && srRef.current) {
      s.srAt = now;
      srRef.current.textContent = text;
    }

    // estilos e medidas: relidos de tempos em tempos (pega troca de tema e de tamanho sem custo por quadro)
    if (!s.look || now - s.lookAt >= STYLE_REFRESH_MS) {
      s.lookAt = now;
      const style = getComputedStyle(host);
      const root = getComputedStyle(document.documentElement);
      const size = parseFloat(style.fontSize);
      const background = root.getPropertyValue("--background").trim() || "#000";
      const key = [style.fontWeight, size, style.fontFamily, style.color, background].join("|");
      if (s.look?.key !== key) {
        const font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
        ctx.font = font;
        // algarismos em células da largura do mais largo: largura tabular estável enquanto giram
        const glyph = Math.max(...Array.from({ length: 10 }, (_, d) => ctx.measureText(String(d)).width));
        const zero = ctx.measureText("0");
        const pad = size * WHEEL_PAD;
        const height = Math.ceil(size * WINDOW);
        // gradientes verticais: os mesmos para todas as rodas
        const body = ctx.createLinearGradient(0, 0, 0, height);
        body.addColorStop(0, "transparent");
        body.addColorStop(0.5, style.color);
        body.addColorStop(1, "transparent");
        const light = ctx.createLinearGradient(0, 0, 0, height);
        light.addColorStop(0, background);
        light.addColorStop(0.3, "transparent");
        light.addColorStop(0.7, "transparent");
        light.addColorStop(1, background);
        s.look = {
          key,
          size,
          font,
          // moeda e separadores menores e na cor secundária: o número é o foco
          prefixFont: `500 ${size * PREFIX_SCALE}px ${style.fontFamily}`,
          separatorFont: `400 ${size * SEPARATOR_SCALE}px ${style.fontFamily}`,
          color: style.color,
          muted: root.getPropertyValue("--muted-foreground").trim() || style.color,
          upTones: tones(style.color, root.getPropertyValue("--counter-up").trim() || style.color),
          downTones: tones(style.color, root.getPropertyValue("--negative").trim() || style.color),
          pad,
          cell: glyph + pad * 2,
          ascent: zero.actualBoundingBoxAscent,
          // desloca a linha de base para o algarismo ficar centrado de verdade na janela (não a caixa da fonte)
          centerShift: (zero.actualBoundingBoxAscent - zero.actualBoundingBoxDescent) / 2,
          height,
          body,
          light,
          separatorWidths: new Map(),
          prefix: null,
        };
      }
    }
    const look = s.look!;

    const wheels = [...text].filter((c) => /\d/.test(c)).length;
    const positions = s.odometer.step(value, wheels, dt);
    const speed = s.odometer.speed;
    // "calor" de cada roda (da direita para a esquerda): 1 enquanto gira, apaga devagar quando para
    const decay = Math.exp(-(dt / 1000) / HEAT_FADE_SECONDS);
    s.heat = positions.map((position, k) => {
      const previous = s.previous[k];
      const moved = previous !== undefined && Math.abs(position - previous) > 1e-4;
      return moved ? 1 : (s.heat[k] ?? 0) * decay;
    });
    s.previous = positions;
    const accentTones = speed >= 0 ? look.upTones : look.downTones;

    // larguras: moeda e separadores medidos uma vez (cache), algarismos em células fixas
    const firstDigit = [...text].findIndex((c) => /\d/.test(c));
    const prefixText = text.slice(0, Math.max(0, firstDigit)).trim();
    const chars = [...text.slice(Math.max(0, firstDigit))];
    if (prefixText && look.prefix?.text !== prefixText) {
      ctx.font = look.prefixFont;
      const metrics = ctx.measureText(prefixText);
      look.prefix = { text: prefixText, width: metrics.width + look.size * PREFIX_GAP, ascent: metrics.actualBoundingBoxAscent };
    }
    const prefix = prefixText ? look.prefix : null;
    for (const char of chars) {
      if (/\d/.test(char) || look.separatorWidths.has(char)) continue;
      ctx.font = look.separatorFont;
      look.separatorWidths.set(char, ctx.measureText(char).width + look.size * 0.02);
    }
    const widths = chars.map((char) => (/\d/.test(char) ? look.cell : look.separatorWidths.get(char)!));
    const width = Math.ceil((prefix?.width ?? 0) + widths.reduce((sum, w) => sum + w, 0));
    const height = look.height;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = `${width}x${height}@${dpr}`;
    if (s.size !== size) {
      s.size = size;
      offscreen.width = Math.round(width * dpr);
      offscreen.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, offscreen.width, offscreen.height);
    ctx.textBaseline = "alphabetic";
    const cy = height / 2;
    const baseline = cy + look.centerShift;
    const radius = look.size * RADIUS;

    // posição de cada caractere (esquerda e centro) e a casa de cada roda (k = 0 é a última)
    const slots: { char: string; left: number; cx: number; k: number }[] = [];
    let x = prefix?.width ?? 0;
    let k = wheels;
    chars.forEach((char, i) => {
      const digit = /\d/.test(char);
      if (digit) k--;
      slots.push({ char, left: x, cx: x + widths[i] / 2, k: digit ? k : -1 });
      x += widths[i];
    });

    // moeda: pequena, na cor secundária, alinhada ao topo dos algarismos (como um índice)
    if (prefix) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = look.prefixFont;
      ctx.textAlign = "left";
      ctx.fillStyle = look.muted;
      ctx.fillText(prefix.text, 0, baseline - look.ascent + prefix.ascent);
    }

    // separadores (milhar, decimal): pequenos, finos e na cor secundária, na linha de base dos algarismos
    ctx.font = look.separatorFont;
    ctx.textAlign = "center";
    ctx.fillStyle = look.muted;
    for (const slot of slots) {
      if (slot.k >= 0) continue;
      ctx.setTransform(dpr, 0, 0, dpr, slot.cx * dpr, baseline * dpr);
      ctx.fillText(slot.char, 0, 0);
    }

    // tambores
    ctx.font = look.font;
    for (const { left, cx, k: wheel } of slots) {
      if (wheel < 0) continue;

      // corpo do tambor: brilho na faixa do meio, bordas escurecendo (o volume do cilindro)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = look.body;
      ctx.beginPath();
      ctx.roundRect(left + look.pad * 0.5, 0, look.cell - look.pad, height, look.size * 0.06);
      ctx.fill();

      // algarismos na face do tambor: sobem/descem com o seno e achatam com o cosseno
      const turns = Math.abs(speed) / 10 ** (wheel + 1);
      const alpha = 1 - Math.min(0.6, Math.max(0, turns - FADE_FROM) * 0.04);
      const glow = s.heat[wheel] ?? 0;
      const position = positions[wheel];
      const base = Math.floor(position);
      const frac = position - base;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, 0, look.cell, height);
      ctx.clip();
      for (let d = -1; d <= 2; d++) {
        const angle = (d - frac) * STEP;
        if (Math.abs(angle) >= Math.PI / 2) continue;
        const c = Math.cos(angle);
        ctx.setTransform(dpr, 0, 0, dpr * c, cx * dpr, (cy + radius * Math.sin(angle) + look.centerShift * c) * dpr);
        const digit = String((((base + d) % 10) + 10) % 10);
        ctx.globalAlpha = alpha;
        // uma pintura só, já na cor misturada pela intensidade do calor (verde por cima com transparência sujava o tom)
        ctx.fillStyle = accentTones[Math.round(glow * (GLOW_STEPS - 1))];
        ctx.fillText(digit, 0, 0);
      }
      ctx.restore();

      // luz de frente: perto das bordas o que está pintado escurece em direção ao fundo (curvatura do cilindro)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = look.light;
      ctx.fillRect(left, 0, look.cell, height);
      ctx.globalCompositeOperation = "source-over";
    }
  });

  return (
    <span ref={hostRef} className={cn("inline-block align-middle", className)}>
      <span ref={srRef} className="sr-only" />
      <canvas ref={canvasRef} aria-hidden className="block" />
    </span>
  );
}
