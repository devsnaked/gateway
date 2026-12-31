import { memo, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Area, AreaChart, ReferenceLine, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/format";
import type { HourlyVolume } from "@/lib/live-store";
import { cn } from "@/lib/utils";

/**
 * Sparkline do volume de hoje por hora: linha fina com área em degradê, sem eixos, sobre uma linha de base que cobre o
 * dia inteiro (as horas que ainda não chegaram ficam só na base e a ponta direita cresce ao vivo). Memoizado: a home
 * re-renderiza a cada quadro, mas a série só muda a cada bloco.
 */
export const DayVolumeSparkline = memo(function DayVolumeSparkline({
  data,
  className,
  style,
}: {
  data: HourlyVolume[];
  className?: string;
  style?: CSSProperties;
}) {
  const { t } = useTranslation();
  const config = { volume: { label: t("home.live.volumeToday"), color: "var(--primary)" } } satisfies ChartConfig;

  return (
    <ChartContainer config={config} className={cn("aspect-auto", className)} style={style} data-testid="day-volume">
      <AreaChart data={data} margin={{ top: 4, right: 2, bottom: 0, left: 2 }}>
        <defs>
          <linearGradient id="fill-day-volume" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-volume)" stopOpacity={0.22} />
            <stop offset="100%" stopColor="var(--color-volume)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="hour" type="number" domain={[0, 23]} hide />
        <YAxis domain={[0, "auto"]} hide />
        <ReferenceLine y={0} stroke="var(--color-volume)" strokeOpacity={0.18} strokeDasharray="2 4" />
        {/* hover suave: o tooltip desliza entre as horas, entra com fade e uma linha fina acompanha o ponto */}
        <ChartTooltip
          isAnimationActive
          animationDuration={450}
          animationEasing="ease-out"
          cursor={{ stroke: "var(--color-volume)", strokeOpacity: 0.25, strokeWidth: 1, style: { transition: "all 450ms ease-out" } }}
          content={
            <ChartTooltipContent
              hideIndicator
              className="duration-300 animate-in fade-in-0 zoom-in-95"
              labelFormatter={(_, payload) => `${String(payload?.[0]?.payload?.hour ?? "").padStart(2, "0")}h`}
              formatter={(_, __, item) => <span className="font-medium tabular-nums">{formatMoney(Number(item.payload.actual))}</span>}
            />
          }
        />
        <Area
          dataKey="volume"
          type="monotone"
          stroke="var(--color-volume)"
          strokeWidth={1.5}
          fill="url(#fill-day-volume)"
          connectNulls={false}
          isAnimationActive={false}
          dot={false}
          activeDot={{
            r: 3.5,
            fill: "var(--color-volume)",
            stroke: "var(--background)",
            strokeWidth: 2,
            style: { transition: "cx 450ms ease-out, cy 450ms ease-out" },
          }}
        />
      </AreaChart>
    </ChartContainer>
  );
});
