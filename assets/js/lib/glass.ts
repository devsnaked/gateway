/**
 * Vidro líquido da home (tooltips do mapa, botão de entrar): bem translúcido, desfoque e saturação do que está atrás,
 * reflexo na borda de cima, contorno fino e sombra suave.
 */
export const GLASS_SURFACE =
  "border border-foreground/15 bg-background/30 text-foreground shadow-[inset_0_1px_0_0_color-mix(in_oklch,var(--foreground)_22%,transparent),inset_0_-1px_0_0_color-mix(in_oklch,var(--foreground)_6%,transparent),0_10px_30px_-10px_color-mix(in_oklch,var(--background)_70%,black)] backdrop-blur-xl backdrop-saturate-150";

/** Tooltips sobre o mapa (transações e marcadores): pílula de uma linha, quase opaca, com desfoque leve. */
export const MAP_PILL =
  "rounded-full border border-border/70 bg-popover/90 px-3 py-1.5 whitespace-nowrap text-popover-foreground shadow-md backdrop-blur-md";
