import { TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Indicador do dashboard. Sem `value` mostra Skeleton. `change` é a variação
 * em relação ao período anterior (fração: 0.12 = +12%).
 */
export function StatCard({
  title,
  icon: Icon,
  value,
  detail,
  change,
  testId,
}: {
  title: string;
  icon: LucideIcon;
  value?: string;
  detail?: string;
  change?: number | null;
  testId?: string;
}) {
  const up = (change ?? 0) >= 0;

  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardDescription className="font-medium">{title}</CardDescription>
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        {value === undefined ? (
          <>
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-3 w-44" />
          </>
        ) : (
          <>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight tabular-nums" data-testid={testId}>
                {value}
              </span>
              {change != null && Number.isFinite(change) && (
                <Badge
                  variant="outline"
                  className={cn("gap-1", up ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}
                >
                  {up ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                  {`${up ? "+" : ""}${Math.round(change * 100)}%`}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{detail}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
