import { Zap } from "lucide-react";

import { cn } from "@/lib/utils";

/** Marca do gateway: ícone em quadrado na cor primária + nome. */
export function BrandLogo({ className, showName = true }: { className?: string; showName?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <Zap className="size-4" fill="currentColor" />
      </span>
      {showName && <span>Gateway</span>}
    </span>
  );
}
