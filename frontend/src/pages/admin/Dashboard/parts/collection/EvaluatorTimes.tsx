import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { EmptyState } from "@/components/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import type { CollectionEvaluators } from "@/api/queries/admin";

import { LedgerCell } from "../LedgerCell";
import { Panel } from "../../../_components/Panel";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · EvaluatorTimes
// ─────────────────────────────────────────────────────────────────────────────

interface EvaluatorProps {
  data: CollectionEvaluators | null;
  loading: boolean;
}

const BUCKETS: { key: string; min: number; max: number }[] = [
  { key: "lt30", min: 0, max: 30 },
  { key: "b30_60", min: 30, max: 60 },
  { key: "b1_2m", min: 60, max: 120 },
  { key: "b2_5m", min: 120, max: 300 },
  { key: "gt5m", min: 300, max: Infinity },
];

function bucketCount(seconds: number[], min: number, max: number): number {
  return seconds.filter((s) => s >= min && s < max).length;
}

/** Ledger de KPIs de evaluadores (únicos / repetidores / evaluaciones / sin huella). */
export function EvaluatorStats({ data, loading }: EvaluatorProps) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-md border border-line bg-surface md:grid-cols-4">
      <LedgerCell
        label={t("admin.collection.evaluators.unique")}
        value={data?.unique_evaluators ?? 0}
        delta={null}
        hint={t("admin.collection.evaluators.perEvaluatorHint")}
        loading={loading}
      />
      <LedgerCell
        label={t("admin.collection.evaluators.repeat")}
        value={data?.repeat_evaluators ?? 0}
        delta={null}
        hint=""
        loading={loading}
      />
      <LedgerCell
        label={t("admin.collection.evaluators.total")}
        value={data?.total_evaluations ?? 0}
        delta={null}
        hint=""
        loading={loading}
      />
      <LedgerCell
        label={t("admin.collection.evaluators.anonymous")}
        value={data?.anonymous_evaluations ?? 0}
        delta={null}
        hint=""
        loading={loading}
      />
    </div>
  );
}

/** Panel "Tiempo por segmento" (histograma config / read+evaluate). */
export function EvaluatorTimes({ data, loading }: EvaluatorProps) {
  const { t } = useTranslation();

  const config: ChartConfig = {
    config: { label: t("admin.collection.evaluators.configSegment"), color: "var(--color-chart-1)" },
    readeval: {
      label: t("admin.collection.evaluators.readevalSegment"),
      color: "var(--color-chart-2)",
    },
  };

  const chartData = useMemo(() => {
    if (!data) return [];
    return BUCKETS.map((b) => ({
      bucket: t(`admin.collection.buckets.${b.key}` as const),
      config: bucketCount(data.timing.config_seconds, b.min, b.max),
      readeval: bucketCount(data.timing.readeval_seconds, b.min, b.max),
    }));
  }, [data, t]);

  const hasTiming = (data?.timing.timed_evaluations ?? 0) > 0;
  const suspicious = data?.timing.suspicious_count ?? 0;

  const suspiciousBadge =
    suspicious > 0 ? (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-danger/16 px-2 py-0.5 font-mono text-xs text-danger">
        <AlertTriangle className="size-3" aria-hidden />
        {t("admin.collection.evaluators.suspicious", {
          n: suspicious,
          secs: data?.timing.threshold_seconds ?? 60,
        })}
      </span>
    ) : null;

  return (
    <Panel
      eyebrow={t("admin.collection.evaluators.eyebrow")}
      title={t("admin.collection.evaluators.timesTitle")}
      headerEnd={suspiciousBadge}
      className="h-full"
    >
      {loading ? (
        <Skeleton className="h-60 w-full bg-line-soft" />
      ) : !hasTiming ? (
        <EmptyState.Inline className="py-6">
          {t("admin.collection.evaluators.noTiming")}
        </EmptyState.Inline>
      ) : (
        <ChartContainer config={config} className="aspect-auto h-60 w-full">
          <BarChart data={chartData} margin={{ left: 8, right: 16, top: 8 }}>
            <CartesianGrid vertical={false} stroke="var(--color-line-soft)" />
            <XAxis
              dataKey="bucket"
              tickLine={false}
              axisLine={false}
              tick={{ fontFamily: "var(--font-mono)", fontSize: 11, fill: "var(--color-ink-soft)" }}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={28}
              tick={{ fontFamily: "var(--font-mono)", fontSize: 11, fill: "var(--color-ink-mute)" }}
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar dataKey="config" fill="var(--color-config)" radius={[3, 3, 0, 0]} />
            <Bar dataKey="readeval" fill="var(--color-readeval)" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ChartContainer>
      )}
    </Panel>
  );
}
