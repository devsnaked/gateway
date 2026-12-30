import { useLayoutEffect, useRef } from "react";

import { useOdometer } from "@/lib/odometer";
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

type CylinderNumberProps = {
  /** Valor contínuo nas unidades da última casa (ex.: centavos), com fração. */
  value: number;
  /** Formata o valor inteiro (moeda, milhar): os dígitos viram tambores e o resto fica parado. */
  format: (value: number) => string;
  className?: string;
};

/**
 * Número em tambores de contador mecânico desenhados em canvas: cada algarismo está num cilindro com volume (corpo com
 * brilho no meio e bordas escuras) e gira em perspectiva (o dígito que sai sobe e achata, o próximo entra por baixo),
 * escurecendo em direção ao fundo perto das bordas como a curvatura iluminada de frente. Mecânica de `useOdometer`.
 * Fonte, tamanho e cores vêm do CSS do elemento; o texto fica num `sr-only` para leitores de tela.
 */
export function CylinderNumber({ value, format, className }: CylinderNumberProps) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const text = format(Math.floor(value));
  const { positions, speed } = useOdometer(value, [...text].filter((c) => /\d/.test(c)).length);

  useLayoutEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!host || !canvas || !ctx) return;

    const style = getComputedStyle(host);
    const size = parseFloat(style.fontSize);
    const font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
    const root = getComputedStyle(document.documentElement);
    const background = root.getPropertyValue("--background").trim() || "#000";
    const muted = root.getPropertyValue("--muted-foreground").trim() || style.color;
    // moeda (o que vem antes do primeiro dígito) e separadores menores e na cor secundária: o número é o foco
    const prefixFont = `500 ${size * PREFIX_SCALE}px ${style.fontFamily}`;
    const separatorFont = `400 ${size * SEPARATOR_SCALE}px ${style.fontFamily}`;
    ctx.font = font;
    // algarismos em células da largura do mais largo: largura tabular estável enquanto giram
    const glyph = Math.max(...Array.from({ length: 10 }, (_, d) => ctx.measureText(String(d)).width));
    const pad = size * WHEEL_PAD;
    const cell = glyph + pad * 2;
    const metrics = ctx.measureText("0");
    // desloca a linha de base para o algarismo ficar centrado de verdade na janela (não a caixa da fonte)
    const centerShift = (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    const firstDigit = [...text].findIndex((c) => /\d/.test(c));
    const prefix = text.slice(0, Math.max(0, firstDigit)).trim();
    const chars = [...text.slice(Math.max(0, firstDigit))];
    ctx.font = prefixFont;
    const prefixWidth = prefix ? ctx.measureText(prefix).width + size * PREFIX_GAP : 0;
    const prefixAscent = prefix ? ctx.measureText(prefix).actualBoundingBoxAscent : 0;
    ctx.font = separatorFont;
    const widths = chars.map((char) => (/\d/.test(char) ? cell : ctx.measureText(char).width + size * 0.02));
    const width = Math.ceil(prefixWidth + widths.reduce((sum, w) => sum + w, 0));
    const height = Math.ceil(size * WINDOW);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";

    const cy = height / 2;
    const baseline = cy + centerShift;
    const radius = size * RADIUS;

    // moeda: pequena, na cor secundária, alinhada ao topo dos algarismos (como um índice)
    if (prefix) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = prefixFont;
      ctx.textAlign = "left";
      ctx.fillStyle = muted;
      ctx.fillText(prefix, 0, baseline - metrics.actualBoundingBoxAscent + prefixAscent);
      ctx.textAlign = "center";
    }

    let x = prefixWidth;
    chars.forEach((char, i) => {
      const left = x;
      const cx = x + widths[i] / 2;
      x += widths[i];

      // separadores (milhar, decimal): pequenos, finos e na cor secundária, na linha de base dos algarismos
      if (!/\d/.test(char)) {
        ctx.setTransform(dpr, 0, 0, dpr, cx * dpr, baseline * dpr);
        ctx.font = separatorFont;
        ctx.fillStyle = muted;
        ctx.fillText(char, 0, 0);
        return;
      }
      ctx.font = font;

      // corpo do tambor: brilho na faixa do meio, bordas escurecendo (o volume do cilindro)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const body = ctx.createLinearGradient(0, 0, 0, height);
      body.addColorStop(0, "transparent");
      body.addColorStop(0.5, style.color);
      body.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.roundRect(left + pad * 0.5, 0, cell - pad, height, size * 0.06);
      ctx.fill();

      // algarismos na face do tambor: sobem/descem com o seno e achatam com o cosseno
      const k = chars.slice(i + 1).filter((c) => /\d/.test(c)).length;
      const turns = Math.abs(speed) / 10 ** (k + 1);
      ctx.globalAlpha = 1 - Math.min(0.6, Math.max(0, turns - FADE_FROM) * 0.04);
      ctx.fillStyle = style.color;
      const position = positions[k];
      const base = Math.floor(position);
      const frac = position - base;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, 0, cell, height);
      ctx.clip();
      for (let d = -1; d <= 2; d++) {
        const angle = (d - frac) * STEP;
        if (Math.abs(angle) >= Math.PI / 2) continue;
        const c = Math.cos(angle);
        ctx.setTransform(dpr, 0, 0, dpr * c, cx * dpr, (cy + radius * Math.sin(angle) + centerShift * c) * dpr);
        ctx.fillText(String((((base + d) % 10) + 10) % 10), 0, 0);
      }
      ctx.restore();

      // luz de frente: perto das bordas o que está pintado escurece em direção ao fundo (curvatura do cilindro)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-atop";
      const light = ctx.createLinearGradient(0, 0, 0, height);
      light.addColorStop(0, background);
      light.addColorStop(0.3, "transparent");
      light.addColorStop(0.7, "transparent");
      light.addColorStop(1, background);
      ctx.fillStyle = light;
      ctx.fillRect(left, 0, cell, height);
      ctx.globalCompositeOperation = "source-over";
    });
  });

  return (
    <span ref={hostRef} className={cn("inline-block align-middle", className)}>
      <span className="sr-only">{text}</span>
      <canvas ref={canvasRef} aria-hidden className="block" />
    </span>
  );
}
