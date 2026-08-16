import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/primitives";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/cn";
import type { SystemTokens } from "@/api/queries/admin";

import { Panel } from "../../../_components/Panel";
import { formatShortDate, TABLE_HEAD_CELL, TABLE_HEAD_ROW, TABLE_ZEBRA } from "../../shared";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · TokensChart
// ─────────────────────────────────────────────────────────────────────────────

interface TokensChartProps {
  data: SystemTokens | null;
  loading: boolean;
}

export function TokensChart({ data, loading }: TokensChartProps) {
  const { t } = useTranslation();
  const config = useMemo<ChartConfig>(
    () => ({ total: { label: t("admin.system.tokens.total"), color: "var(--color-chart-1)" } }),
    [t],
  );
  const hasData = (data?.totals.total ?? 0) > 0;

  return (
    <Panel
      eyebrow={t("admin.system.tokens.eyebrow")}
      title={t("admin.system.tokens.title")}
      meta={
        data
          ? `${t("admin.system.tokens.total")}: ${data.totals.total.toLocaleString()} · ${t("admin.system.tokens.prompt")}: ${data.totals.prompt.toLocaleString()} · ${t("admin.system.tokens.completion")}: ${data.totals.completion.toLocaleString()}`
          : undefined
      }
      flushBody
    >
        {loading ? (
          <div className="p-5">
            <Skeleton className="h-60 w-full bg-line-soft" />
          </div>
        ) : !hasData ? (
          <EmptyState.Inline className="py-6">{t("admin.system.tokens.empty")}</EmptyState.Inline>
        ) : (
          <>
            <div className="p-5 pb-0">
            <ChartContainer config={config} className="aspect-auto h-60 w-full">
              <AreaChart data={data!.daily} margin={{ left: 8, right: 12, top: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="fillTokens" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-chart-1)" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="var(--color-chart-1)" stopOpacity={0.05} />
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
                <YAxis tickLine={false} axisLine={false} tickMargin={8} width={44} />
                <ChartTooltip
                  cursor={{ stroke: "var(--color-line)", strokeDasharray: "3 3" }}
                  content={
                    <ChartTooltipContent labelFormatter={(v) => formatShortDate(v as string)} indicator="line" />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  stroke="var(--color-chart-1)"
                  strokeWidth={2}
                  fill="url(#fillTokens)"
                />
              </AreaChart>
            </ChartContainer>
            </div>

            <Table>
              <TableHeader>
                <TableRow className={TABLE_HEAD_ROW}>
                  <TableHead className={TABLE_HEAD_CELL}>{t("admin.system.tokens.model")}</TableHead>
                  <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>
                    {t("admin.system.tokens.prompt")}
                  </TableHead>
                  <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>
                    {t("admin.system.tokens.completion")}
                  </TableHead>
                  <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>
                    {t("admin.system.tokens.total")}
                  </TableHead>
                  <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>
                    {t("admin.system.tokens.generations")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={TABLE_ZEBRA}>
                {data!.by_model.map((r) => (
                  <TableRow key={r.model} className="border-line-soft">
                    <TableCell className="font-mono text-xs text-ink-soft">{r.model}</TableCell>
                    <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                      {r.prompt.toLocaleString()}
                    </TableCell>
                    <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                      {r.completion.toLocaleString()}
                    </TableCell>
                    <TableCell className="tnum text-right font-mono text-xs text-ink">
                      {r.total.toLocaleString()}
                    </TableCell>
                    <TableCell className="tnum text-right font-mono text-xs text-ink-mute">
                      {r.generations.toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
    </Panel>
  );
}
