import { cn } from "@/lib/utils";

/** Quanto o arco do carregamento ocupa do círculo (fração). */
const LOADING_ARC = 0.28;

type IntentStatusIconProps = {
  /** A resposta chegou: o arco fecha e a marca se desenha. */
  resolved: boolean;
  succeeded: boolean;
  className?: string;
};

/**
 * Ícone de status de um intent: enquanto processa, um arco gira; quando a resposta chega, o arco se fecha num círculo
 * na cor do resultado, o fundo acende de leve, o ✓ (sucesso) ou o ✕ (falha) se desenha por dentro e o ícone dá um
 * pulo. Tudo por transições CSS: o arco continua girando por baixo, invisível num círculo completo.
 */
export function IntentStatusIcon({ resolved, succeeded, className }: IntentStatusIconProps) {
  const tone = !resolved ? "text-muted-foreground" : succeeded ? "text-positive" : "text-negative";
  // cada traço da marca se desenha com pathLength 1: deslocamento 1 = escondido, 0 = inteiro
  const stroke = (delay: number) => ({
    strokeDasharray: 1,
    strokeDashoffset: resolved ? 0 : 1,
    transition: `stroke-dashoffset 260ms cubic-bezier(0.65, 0, 0.35, 1) ${delay}ms`,
  });

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn("size-4 shrink-0 transition-colors duration-300", tone, resolved && "animate-[intent-pop_450ms_ease-out_240ms]", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* fundo que acende quando o resultado chega */}
      <circle cx={12} cy={12} r={9} fill="currentColor" stroke="none" style={{ opacity: resolved ? 0.16 : 0, transition: "opacity 300ms ease-out 200ms" }} />
      {/* arco do carregamento: gira sempre; no resultado se estende até fechar o círculo */}
      <g className="origin-center animate-spin">
        <circle
          cx={12}
          cy={12}
          r={9}
          pathLength={1}
          style={{
            strokeDasharray: resolved ? "1 0" : `${LOADING_ARC} 1`,
            transition: "stroke-dasharray 320ms ease-out",
          }}
        />
      </g>
      {succeeded ? (
        <path d="M8 12.5l2.75 2.75L16.25 9.5" pathLength={1} style={stroke(260)} />
      ) : (
        <>
          <path d="M9.25 9.25l5.5 5.5" pathLength={1} style={stroke(260)} />
          <path d="M14.75 9.25l-5.5 5.5" pathLength={1} style={stroke(380)} />
        </>
      )}
    </svg>
  );
}
