import type { ReactNode, Ref } from "react";

import { gridToPercent, type GridPoint } from "@/lib/partners";
import { cn } from "@/lib/utils";

/**
 * Âncora de tamanho zero num ponto da grade do mapa (filha do contêiner do mapa). Dois níveis: o de fora o
 * `LiveWorldMap` desloca a cada quadro com a mesma onda que o canvas aplica aos pontos (`data-wave`); o de dentro desfaz
 * o zoom do mapa (`--zoom`), para o conteúdo manter o tamanho na tela. O conteúdo se posiciona a partir dela; fica num
 * elemento à parte porque as animações de entrada do conteúdo usam o `transform` dele.
 */
export function WaveAnchor({ at, ref, className, children }: { at: GridPoint; ref?: Ref<HTMLSpanElement>; className?: string; children: ReactNode }) {
  return (
    // camada própria (will-change): o balanço a cada quadro só recompõe, sem repintar o mapa
    <span data-wave="" data-gx={at.x} data-gy={at.y} className={cn("absolute size-0 will-change-transform", className)} style={gridToPercent(at)}>
      <span ref={ref} className="absolute size-0" style={{ scale: "calc(1 / var(--zoom, 1))" }}>
        {children}
      </span>
    </span>
  );
}
