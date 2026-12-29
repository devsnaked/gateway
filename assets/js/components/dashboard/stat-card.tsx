import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Métrica da faixa do dashboard. Sem `value` mostra Skeleton. `change` é a
 * variação em relação ao período anterior (fração: 0.12 = +12%).
 */
export function Metric({
  title,
  value,
  detail,
  change,
  changeLabel,
  testId,
}: {
  title: string;
  value?: string;
  detail?: string;
  change?: number | null;
  changeLabel?: string;
  testId?: string;
}) {
  const up = (change ?? 0) >= 0;

  return (
    <div className="min-w-0 space-y-1 px-4 py-3">
      <div className="text-xs font-medium text-muted-foreground">{title || <Skeleton className="h-3 w-24" />}</div>
      {value === undefined ? (
        <>
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-3 w-40" />
        </>
      ) : (
        <>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-semibold tracking-tight tabular-nums" data-testid={testId}>
              {value}
            </span>
            {change != null && Number.isFinite(change) && (
              <span
                title={changeLabel}
                className={cn(
                  "text-xs font-medium tabular-nums",
                  up ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400",
                )}
              >
                {`${up ? "+" : ""}${Math.round(change * 100)}%`}
              </span>
            )}
          </div>
          <p className="truncate text-xs text-muted-foreground">{detail}</p>
        </>
      )}
    </div>
  );
}
