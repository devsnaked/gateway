import { useEffect, useRef, useState, type RefObject } from "react";

import type { ScreenPoint } from "@/components/live-world-map";
import type { LiveEvent } from "@/lib/live-activity";
import { cn } from "@/lib/utils";

/** Quanto dura o voo da partícula até o total (ms). */
const FLIGHT_MS = 1_000;
/** Curva de tempo do voo: arranca devagar, acelera e pousa suave (a mesma na cabeça e no rastro). */
const FLIGHT_EASING = "cubic-bezier(0.55, 0, 0.25, 1)";
/**
 * Camadas do rastro, em fração do comprimento do arco: traços que terminam na cabeça, do mais curto e forte ao mais
 * longo e fraco; somados, a linha afina e esmaece para trás.
 */
const TRAIL = [
  { length: 0.07, opacity: 0.95, width: 1.6 },
  { length: 0.16, opacity: 0.45, width: 1.3 },
  { length: 0.3, opacity: 0.18, width: 1 },
];

type TransferParticleProps = {
  from: ScreenPoint;
  kind: LiveEvent["kind"];
  /** Elemento de destino (o total processado): a partícula voa até o centro dele e ele pulsa na chegada. */
  target: RefObject<HTMLElement | null>;
  onDone: () => void;
};

/**
 * Partícula que sai do ponto da transação no mapa e voa em arco até o total processado, puxando uma linha com brilho
 * suave; ao chegar, o total pulsa de leve. Fica abaixo do bloco do contador (passa por trás dele). O arco é um path
 * SVG: a cabeça corre nele por `offset-path` e o rastro são traços do próprio path com `stroke-dashoffset` animado.
 */
export function TransferParticle({ from, kind, target, onDone }: TransferParticleProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const headRef = useRef<HTMLSpanElement>(null);
  const trailRefs = useRef<(SVGPathElement | null)[]>([]);
  const done = useRef(onDone);
  done.current = onDone;
  // o arco é fixado quando a partícula nasce (a página re-renderiza a cada quadro e o alvo pulsa na chegada)
  const [path] = useState(() => {
    const box = target.current?.getBoundingClientRect();
    if (!box) return null;
    const to = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    // ponto de controle acima dos dois extremos: o voo sobe e desce em arco
    return `M${from.x} ${from.y} Q${(from.x + to.x) / 2} ${Math.min(from.y, to.y) - 160} ${to.x} ${to.y}`;
  });

  useEffect(() => {
    const head = headRef.current;
    const svg = svgRef.current;
    if (!path || !head || !svg) {
      done.current();
      return;
    }
    const timing = { duration: FLIGHT_MS, easing: FLIGHT_EASING, fill: "both" as const };
    // com offset-path o centro do elemento já fica sobre o caminho: só a escala muda
    const flight = head.animate(
      [
        { offsetDistance: "0%", transform: "scale(1.2)" },
        { offsetDistance: "100%", transform: "scale(0.6)" },
      ],
      timing,
    );
    // cada traço cobre [p − comprimento, p] do arco: dashoffset = comprimento − p, com p de 0 a 1
    const trails = trailRefs.current.map((stroke, i) =>
      stroke?.animate([{ strokeDashoffset: TRAIL[i].length }, { strokeDashoffset: TRAIL[i].length - 1 }], timing),
    );
    flight.onfinish = () => {
      target.current?.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.03)", offset: 0.35 }, { transform: "scale(1)" }],
        { duration: 480, easing: "ease-out" },
      );
      // o rastro termina de entrar no número e some
      svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" }).onfinish = () => done.current();
    };
    return () => {
      flight.cancel();
      trails.forEach((trail) => trail?.cancel());
    };
    // a partícula voa uma vez, com a origem e o alvo do momento em que nasceu
  }, []);

  if (!path) return null;

  return (
    <span aria-hidden className={cn("pointer-events-none fixed inset-0 z-[5]", kind === "charge" ? "text-positive" : "text-negative")}>
      {/* rastro neutro (cor do texto); só a cabeça leva a cor do tipo */}
      <svg ref={svgRef} className="absolute inset-0 size-full overflow-visible text-foreground drop-shadow-[0_0_4px_currentColor]">
        {TRAIL.map((layer, i) => (
          <path
            key={i}
            ref={(element) => {
              trailRefs.current[i] = element;
            }}
            d={path}
            pathLength={1}
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth={layer.width}
            strokeOpacity={layer.opacity}
            // um traço e um vazio maior que o arco: só um pedaço aparece
            strokeDasharray={`${layer.length} 2`}
            strokeDashoffset={layer.length}
          />
        ))}
      </svg>
      <span
        ref={headRef}
        className="absolute top-0 left-0 size-1.5 rounded-full bg-current shadow-[0_0_10px_2px_currentColor]"
        style={{ offsetPath: `path("${path}")`, offsetRotate: "0deg" }}
      />
    </span>
  );
}
