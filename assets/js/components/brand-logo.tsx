import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * Símbolo da Zorvion: um "Z" de fita metálica dobrada, redesenhado em SVG a partir da logo. As cores são as do prata e
 * do aço da marca (identidade visual), não tokens do tema; os ids dos degradês são únicos por instância.
 */
export function BrandMark({ className }: { className?: string }) {
  const id = useId();

  return (
    <svg viewBox="0 0 1568 1223" aria-hidden className={cn("h-7 w-auto shrink-0", className)}>
      <defs>
        {/* faixa de cima: prata com reflexos em diagonal */}
        <linearGradient id={`${id}-top`} x1="300" y1="0" x2="1150" y2="520" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#c9cfda" />
          <stop offset="0.2" stopColor="#f2f4f8" />
          <stop offset="0.36" stopColor="#b3bbc8" />
          <stop offset="0.55" stopColor="#e9edf3" />
          <stop offset="0.75" stopColor="#a8b1c0" />
          <stop offset="0.9" stopColor="#7f899a" />
          <stop offset="1" stopColor="#6c7588" />
        </linearGradient>
        {/* diagonal: aço escuro no alto da dobra, prata embaixo */}
        <linearGradient id={`${id}-mid`} x1="1200" y1="400" x2="250" y2="1050" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#353e4f" />
          <stop offset="0.35" stopColor="#6f7a8d" />
          <stop offset="0.7" stopColor="#a7b0bf" />
          <stop offset="1" stopColor="#dfe4ec" />
        </linearGradient>
        {/* faixa de baixo: escuro dentro da dobra, brilho à direita */}
        <linearGradient id={`${id}-bottom`} x1="410" y1="0" x2="1500" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2d3646" />
          <stop offset="0.3" stopColor="#6f7a8d" />
          <stop offset="0.55" stopColor="#a9b1c0" />
          <stop offset="0.72" stopColor="#eef1f6" />
          <stop offset="0.86" stopColor="#c9ced8" />
          <stop offset="1" stopColor="#dde1e8" />
        </linearGradient>
      </defs>
      <g stroke="#dfe3ea" strokeWidth="4" strokeLinejoin="round">
        <path
          fill={`url(#${id}-top)`}
          d="M105 378 L345 125 C375 90 420 65 490 65 L1290 65 C1390 65 1455 140 1455 235 C1455 300 1420 350 1365 392 L1210 520 C1222 455 1190 385 1075 378 Z"
        />
        <path
          fill={`url(#${id}-mid)`}
          d="M830 378 L1075 378 C1190 385 1222 455 1210 520 L680 820 C560 880 430 940 412 1040 C400 1100 440 1150 520 1160 L230 1160 C120 1160 60 1080 62 1000 C64 940 95 895 130 862 C330 680 560 500 830 378 Z"
        />
        <path
          fill={`url(#${id}-bottom)`}
          d="M680 820 L1500 820 L1290 1110 C1250 1150 1180 1160 1085 1160 L520 1160 C440 1150 400 1100 412 1040 C430 940 560 880 680 820 Z"
        />
      </g>
    </svg>
  );
}

/** Marca do gateway: o símbolo e o nome em caixa alta espaçada, como na logo. */
export function BrandLogo({ className, showName = true }: { className?: string; showName?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark />
      {showName && <span className="text-sm font-medium tracking-[0.32em] uppercase">Zorvion</span>}
    </span>
  );
}
