import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";

import { clamp, easeInOut, easeOut, FLOW_AT, flowProgress } from "@/components/flow-canvas";
import { IntentStatusIcon } from "@/components/intent-status-icon";
import { onFrame } from "@/lib/frame-loop";
import { MAP_PILL } from "@/lib/glass";
import { FLOW_DURATION, type LiveEvent } from "@/lib/live-activity";
import { cn } from "@/lib/utils";

/** O que a âncora da cidade recebe: o elemento posicionado sobre ela e o conteúdo, que se posiciona a partir dele. */
export type FlowAnchorProps = { ref?: Ref<HTMLSpanElement>; className?: string; children: ReactNode };

/** Distância do tooltip até o ponto (px) e margem mínima até a borda da tela (px). */
const TOOLTIP_GAP = 10;
const SCREEN_MARGIN = 12;
/** Entrada do tooltip (ms). */
const TOOLTIP_ENTER_MS = 200;

/** Ícone ✓/✕ na cidade de um fluxo sem tooltip quando a resposta chega: o arco fecha, a marca se desenha e some. */
function OriginBadge({ anchor, succeeded }: { anchor: (props: FlowAnchorProps) => ReactNode; succeeded: boolean }) {
  // monta em carregamento e resolve no quadro seguinte, para a transição do arco e da marca rodar
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return anchor({
    className: "pointer-events-none z-[1]",
    children: (
      <span className="absolute flex -translate-1/2 rounded-full bg-popover/90 p-0.5 shadow-sm animate-[origin-badge_1400ms_ease-out_forwards]">
        <IntentStatusIcon resolved={shown} succeeded={succeeded} className="size-3.5" />
      </span>
    ),
  });
}

type RequestFlowProps = {
  event: LiveEvent;
  /**
   * Âncora na cidade onde a transação aconteceu: no mapa plano, a que balança com as ondas (`WaveAnchor`); no globo,
   * a que acompanha a rotação.
   */
  anchor: (props: FlowAnchorProps) => ReactNode;
  /** Quando o fluxo começou (relógio do quadro), compartilhado com o canvas dos traços. */
  starts: Map<number, number>;
  /** Conteúdo do tooltip (já traduzido pela página): em processamento até a resposta voltar, depois o resultado. Sem
   *  ele (perto de outro tooltip aberto) só aparece o ✓/✕ na cidade quando a resposta chega. */
  tooltip?: (resolved: boolean) => ReactNode;
  /** Chamado quando a resposta de sucesso volta à cidade, com a posição dela na tela (px do viewport). */
  onEnd?: (event: LiveEvent, at: { x: number; y: number }) => void;
};

/**
 * A parte em DOM do fluxo de uma requisição (os traços e a partícula ficam no `FlowCanvas`): o tooltip abre na cidade
 * como um intent em processamento, fica enquanto a requisição vai e volta, mostra o resultado quando a resposta chega
 * e sai; sem tooltip, um ✓/✕ aparece na cidade. No sucesso, o valor sai da cidade para o total. A animação é escrita
 * direto no DOM pelo relógio único (`frame-loop`); o React só re-renderiza quando o resultado chega.
 */
export function RequestFlow({ event, anchor, starts, tooltip, onEnd }: RequestFlowProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const [resolved, setResolved] = useState(false);
  const succeeded = event.status === "succeeded";
  // o tooltip desloca na horizontal para não sair da tela (medido uma vez, antes de pintar)
  const shift = useRef(0);

  useLayoutEffect(() => {
    const anchor = anchorRef.current?.getBoundingClientRect();
    const width = tooltipRef.current?.offsetWidth ?? 0;
    if (!anchor) return;
    const left = anchor.left - width / 2;
    const right = anchor.left + width / 2;
    shift.current = Math.max(0, SCREEN_MARGIN - left) + Math.min(0, window.innerWidth - SCREEN_MARGIN - right);
  }, []);

  useEffect(() => {
    let settled = false;
    return onFrame("write", (now) => {
      const start = starts.get(event.id);
      if (start === undefined) return;
      const elapsed = now - start;
      if (elapsed > FLOW_DURATION) return;

      // tooltip: entra, fica durante todo o fluxo (o conteúdo troca quando a resposta chega) e sai subindo de leve
      const tip = tooltipRef.current;
      if (tip) {
        const enter = easeOut(clamp(elapsed / TOOLTIP_ENTER_MS));
        const exit = easeInOut(flowProgress(elapsed, "fade"));
        tip.style.opacity = String(enter * (1 - exit));
        tip.style.transform = `translateX(calc(-50% + ${shift.current}px)) translateY(${(1 - enter) * 4 - exit * 4}px) scale(${(0.94 + 0.06 * enter) * (1 - 0.04 * exit)})`;
      }

      // a resposta chegou: o tooltip mostra o resultado e, se deu certo, o valor sai da cidade para o total
      if (!settled && elapsed >= FLOW_AT.result) {
        settled = true;
        setResolved(true);
        const box = anchorRef.current?.getBoundingClientRect();
        if (succeeded && box) onEndRef.current?.(event, { x: box.left, y: box.top });
      }
    });
  }, [event, starts, succeeded]);

  return (
    <>
      {tooltip &&
        anchor({
          ref: anchorRef,
          className: "pointer-events-none z-[1]",
          children: (
            <div
              ref={tooltipRef}
              className={cn(MAP_PILL, "absolute left-0")}
              style={{
                bottom: TOOLTIP_GAP,
                opacity: 0,
                transform: "translateX(-50%) scale(0.94)",
                transformOrigin: `50% calc(100% + ${TOOLTIP_GAP}px)`,
              }}
            >
              {tooltip(resolved)}
            </div>
          ),
        })}
      {!tooltip && resolved && <OriginBadge anchor={anchor} succeeded={succeeded} />}
    </>
  );
}
