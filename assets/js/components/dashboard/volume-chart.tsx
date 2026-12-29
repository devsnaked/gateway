import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { useTranslation } from "react-i18next";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatMoney } from "@/lib/format";
import i18n from "@/i18n";

export interface SeriesPoint {
  date: string;
  chargesCents: number;
  payoutsCents: number;
}

const formatDay = (iso: string) =>
  new Intl.DateTimeFormat(i18n.language, { day: "2-digit", month: "short", timeZone: "UTC" }).format(new Date(iso));

const formatCompact = (cents: number) =>
  new Intl.NumberFormat(i18n.language, { notation: "compact", style: "currency", currency: "BRL" }).format(cents / 100);

/** Volume diário concluído: cobranças pagas e pagamentos concluídos. */
export function VolumeChart({ data, showCharges, showPayouts }: { data: SeriesPoint[]; showCharges: boolean; showPayouts: boolean }) {
  const { t } = useTranslation();

  const config = {
    chargesCents: { label: t("dashboard.chartCharges"), color: "var(--chart-1)" },
    payoutsCents: { label: t("dashboard.chartPayouts"), color: "var(--chart-2)" },
  } satisfies ChartConfig;

  return (
    <ChartContainer config={config} className="aspect-auto h-60 w-full" data-testid="volume-chart">
      <AreaChart data={data} margin={{ left: 4, right: 12, top: 8 }}>
        <defs>
          {(["chargesCents", "payoutsCents"] as const).map((key) => (
            <linearGradient key={key} id={`fill-${key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={`var(--color-${key})`} stopOpacity={0.16} />
              <stop offset="95%" stopColor={`var(--color-${key})`} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} tickFormatter={formatDay} />
        <YAxis tickLine={false} axisLine={false} width={64} tickFormatter={formatCompact} />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              indicator="dot"
              labelFormatter={(value) => formatDay(String(value))}
              formatter={(value, name) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">{config[name as keyof typeof config]?.label}</span>
                  <span className="font-mono font-medium tabular-nums">{formatMoney(Number(value))}</span>
                </div>
              )}
            />
          }
        />
        {showCharges && (
          <Area dataKey="chargesCents" type="monotone" fill="url(#fill-chargesCents)" stroke="var(--color-chargesCents)" strokeWidth={1.5} />
        )}
        {showPayouts && (
          <Area dataKey="payoutsCents" type="monotone" fill="url(#fill-payoutsCents)" stroke="var(--color-payoutsCents)" strokeWidth={1.5} />
        )}
        <ChartLegend content={<ChartLegendContent />} />
      </AreaChart>
    </ChartContainer>
  );
}
