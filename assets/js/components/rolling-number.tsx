import { useOdometer } from "@/lib/odometer";
import { cn } from "@/lib/utils";

/** Fita da roda: 0 a 9 e o 0 de novo, para a virada do 9 para o 0 sair sem salto. */
const STRIP = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
/** Voltas por segundo a partir das quais a roda começa a esmaecer (passa rápido demais para ler os dígitos). */
const FADE_FROM = 1.5;

/**
 * Uma roda: a fita rola até a posição (fracionária) e esmaece quando gira rápido (opacidade em vez de desfoque: o
 * `filter` repintado a cada quadro derruba o FPS).
 */
function DigitWheel({ position, turnsPerSecond }: { position: number; turnsPerSecond: number }) {
  const fade = Math.min(0.55, Math.max(0, turnsPerSecond - FADE_FROM) * 0.04);
  return (
    <span
      aria-hidden
      className="relative inline-block h-[1.1em] overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]"
    >
      <span className="block" style={{ transform: `translateY(-${(position / STRIP.length) * 100}%)`, opacity: 1 - fade }}>
        {STRIP.map((d, i) => (
          <span key={i} className="block h-[1.1em] leading-[1.1em]">
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}

type RollingNumberProps = {
  /** Valor contínuo nas unidades da última casa (ex.: centavos), com fração. */
  value: number;
  /** Formata o valor inteiro (moeda, milhar): os dígitos viram rodas e o resto fica parado. */
  format: (value: number) => string;
  className?: string;
};

/**
 * Número em rodas de hodômetro feitas de HTML, para números pequenos: as rodas seguem o vai-um mecânico com
 * velocidade limitada (ver `useOdometer`). Para o número grande, com perspectiva de cilindro, `CylinderNumber`.
 */
export function RollingNumber({ value, format, className }: RollingNumberProps) {
  const text = format(Math.floor(value));
  const chars = [...text];
  const { positions, speed } = useOdometer(value, chars.filter((c) => /\d/.test(c)).length);

  return (
    <span className={cn("inline-flex items-center leading-[1.1em] whitespace-pre", className)}>
      <span className="sr-only">{text}</span>
      {chars.map((char, i) => {
        const fromRight = chars.length - i;
        if (!/\d/.test(char)) {
          return (
            <span key={`s${fromRight}`} aria-hidden>
              {char}
            </span>
          );
        }
        // casa decimal da roda: quantos dígitos há à direita dela
        const k = chars.slice(i + 1).filter((c) => /\d/.test(c)).length;
        return <DigitWheel key={`d${fromRight}`} position={positions[k]} turnsPerSecond={Math.abs(speed) / 10 ** (k + 1)} />;
      })}
    </span>
  );
}
