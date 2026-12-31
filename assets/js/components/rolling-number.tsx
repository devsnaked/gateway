import { useRef, useState } from "react";

import { useFrame } from "@/lib/frame-loop";
import { Odometer } from "@/lib/odometer";
import { cn } from "@/lib/utils";

/** Fita da roda: 0 a 9 e o 0 de novo, para a virada do 9 para o 0 sair sem salto. */
const STRIP = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
/** Voltas por segundo a partir das quais a roda começa a esmaecer (passa rápido demais para ler os dígitos). */
const FADE_FROM = 1.5;
/** De quanto em quanto tempo o texto acessível é atualizado (ms): leitores de tela não precisam de cada quadro. */
const SR_REFRESH_MS = 1_000;

/** Forma do número formatado (dígitos viram 0): só quando ela muda (mais uma casa, outro separador) a estrutura re-renderiza. */
const shapeOf = (text: string) => text.replace(/\d/g, "0");

type RollingNumberProps = {
  /** Lê o valor contínuo nas unidades da última casa (ex.: centavos), com fração; chamado uma vez por quadro. */
  read: () => number;
  /** Formata o valor inteiro (moeda, milhar): os dígitos viram rodas e o resto fica parado. */
  format: (value: number) => string;
  className?: string;
};

/**
 * Número em rodas de hodômetro feitas de HTML, para números pequenos: as rodas seguem o vai-um mecânico com
 * velocidade limitada (`Odometer`) e esmaecem quando giram rápido (opacidade em vez de desfoque: o `filter` repintado a
 * cada quadro derruba o FPS). As posições são escritas direto no DOM pelo relógio único (`frame-loop`); o React só
 * re-renderiza quando muda a forma do número. Para o número grande, com perspectiva de cilindro, `CylinderNumber`.
 */
export function RollingNumber({ read, format, className }: RollingNumberProps) {
  const [shape, setShape] = useState(() => shapeOf(format(Math.floor(read()))));
  // rodas indexadas da direita para a esquerda (k = 0 é a última casa)
  const strips = useRef<(HTMLSpanElement | null)[]>([]);
  const srRef = useRef<HTMLSpanElement>(null);
  const state = useRef({ odometer: new Odometer(), drawn: [] as number[], srAt: -Infinity });

  useFrame("write", (now, dt) => {
    const value = read();
    const text = format(Math.floor(value));
    const nextShape = shapeOf(text);
    if (nextShape !== shape) setShape(nextShape);
    const s = state.current;
    if (now - s.srAt >= SR_REFRESH_MS && srRef.current) {
      s.srAt = now;
      srRef.current.textContent = text;
    }
    const positions = s.odometer.step(value, [...text].filter((c) => /\d/.test(c)).length, dt);
    positions.forEach((position, k) => {
      const strip = strips.current[k];
      // só escreve o que mudou: rodas paradas não custam nada
      if (!strip || s.drawn[k] === position) return;
      s.drawn[k] = position;
      const fade = Math.min(0.55, Math.max(0, Math.abs(s.odometer.speed) / 10 ** (k + 1) - FADE_FROM) * 0.04);
      strip.style.transform = `translateY(-${(position / STRIP.length) * 100}%)`;
      strip.style.opacity = String(1 - fade);
    });
  });

  const chars = [...shape];
  let k = chars.filter((c) => /\d/.test(c)).length;
  const text = format(Math.floor(read()));
  return (
    <span className={cn("inline-flex items-center leading-[1.1em] whitespace-pre", className)}>
      <span ref={srRef} className="sr-only" />
      {chars.map((char, i) => {
        const fromRight = chars.length - i;
        if (char !== "0") {
          return (
            <span key={`s${fromRight}`} aria-hidden>
              {[...text][i] ?? char}
            </span>
          );
        }
        const wheel = --k;
        return (
          <span
            key={`d${fromRight}`}
            aria-hidden
            className="relative inline-block h-[1.1em] overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]"
          >
            <span
              ref={(element) => {
                strips.current[wheel] = element;
                // roda recém-criada: força a primeira escrita
                if (element) state.current.drawn[wheel] = Number.NaN;
              }}
              className="block will-change-transform"
            >
              {STRIP.map((d, j) => (
                <span key={j} className="block h-[1.1em] leading-[1.1em]">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
