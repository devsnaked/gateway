import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";

/** Pares rótulo/valor em linhas (rótulo à esquerda), duas colunas no desktop; sem `items` mostra Skeleton. */
export function DetailList({ items, skeletonCount = 6 }: { items?: [string, ReactNode][]; skeletonCount?: number }) {
  return (
    <dl className="grid gap-x-10 text-sm sm:grid-cols-2">
      {items
        ? items.map(([label, value]) => (
            <div key={label} className="flex min-w-0 items-baseline gap-4 border-b border-dashed py-2 last:border-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-0">
              <dt className="w-36 shrink-0 text-muted-foreground">{label}</dt>
              <dd className="min-w-0 flex-1 break-words">{value ?? "—"}</dd>
            </div>
          ))
        : Array.from({ length: skeletonCount }, (_, index) => (
            <div key={index} className="flex items-center gap-4 border-b border-dashed py-2.5">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3.5 w-40" />
            </div>
          ))}
    </dl>
  );
}
