import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminTimeseries } from "@/types/api";
import { Panel } from "../../_components/Panel";
import { formatShortDate, mergeSeries } from "../shared";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · TimeSeriesSection
// ─────────────────────────────────────────────────────────────────────────────

interface TimeSeriesSectionProps {
  series: AdminTimeseries | null;
  loading: boolean;
  days: number;
  rangeLabel: string;
}

export function TimeSeriesSection({ series, loading, days, rangeLabel }: TimeSeriesSectionProps) {
  const { t } = useTranslation();

  // Memoizado: depende de `t` (estable) y evita recrear el objeto en cada
  // render — disparaba re-renders innecesarios en <ChartContainer>.
  const chartConfig = useMemo<ChartConfig>(
    () => ({
      generaciones: { label: t("admin.series.generations"), color: "var(--color-chart-1)" },
      evaluaciones: { label: t("admin.series.evaluations"), color: "var(--color-chart-2)" },
    }),
    [t],
  );

  const daily = useMemo(() => {
    if (!series) return [];
    return mergeSeries(series.generations, series.human_evaluations, series.judge_evaluations);
  }, [series]);

  return (
    <section className="mt-6">
      <Panel
        eyebrow={t("admin.series.eyebrow")}
        title={
          <>
            {t("admin.series.titlePart1")}{" "}
            <em>{t("admin.series.titlePart2")}</em> {t("admin.series.titlePart3")}
          </>
        }
        meta={t("admin.series.rangeLabel", { days, label: rangeLabel })}
      >
          {loading ? (
            <Skeleton className="h-70 w-full bg-line-soft" />
          ) : (
            <ChartContainer config={chartConfig} className="aspect-auto h-70 w-full">
              <AreaChart data={daily} margin={{ left: 8, right: 12, top: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="fillGen" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-chart-1)" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="var(--color-chart-1)" stopOpacity={0.05} />
                  </linearGradient>
                  <linearGradient id="fillEval" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-chart-2)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="var(--color-chart-2)" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--color-line-soft)" />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  minTickGap={24}
                  tickFormatter={formatShortDate}
                />
                <YAxis tickLine={false} axisLine={false} tickMargin={8} width={32} />
                <ChartTooltip
                  cursor={{ stroke: "var(--color-line)", strokeDasharray: "3 3" }}
                  content={
                    <ChartTooltipContent
                      labelFormatter={(v) => formatShortDate(v as string)}
                      indicator="line"
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="generaciones"
                  stroke="var(--color-chart-1)"
                  strokeWidth={2}
                  fill="url(#fillGen)"
                />
                <Area
                  type="monotone"
                  dataKey="evaluaciones"
                  stroke="var(--color-chart-2)"
                  strokeWidth={2}
                  fill="url(#fillEval)"
                />
                <ChartLegend content={<ChartLegendContent />} />
              </AreaChart>
            </ChartContainer>
          )}
      </Panel>
    </section>
  );
}
