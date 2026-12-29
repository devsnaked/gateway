import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";

/** Pares rótulo/valor em grade; sem `items` mostra Skeleton. */
export function DetailList({ items, skeletonCount = 6 }: { items?: [string, ReactNode][]; skeletonCount?: number }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items
        ? items.map(([label, value]) => (
            <div key={label} className="min-w-0 space-y-1">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-sm break-all">{value ?? "—"}</dd>
            </div>
          ))
        : Array.from({ length: skeletonCount }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
    </dl>
  );
}
