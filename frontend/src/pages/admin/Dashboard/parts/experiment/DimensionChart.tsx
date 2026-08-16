import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { EmptyState } from "@/components/primitives";
import { Panel } from "../../../_components/Panel";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExperimentDimensions } from "@/api/queries/admin";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · DimensionChart
// ─────────────────────────────────────────────────────────────────────────────

// Tope de la rúbrica (5 dimensiones enteras 1..10) — espeja JUDGE_SCORE_MAX
// del backend (`src/core/db/enums.py`).
const SCORE_MAX = 10;

// Paleta cálida del sistema (handoff §Componentes). El 3er tono es `--ink-soft`
// (carbón cálido) y reemplaza al azul/negro que rompía el sistema para el 3er
// grupo (p. ej. Modo 4, arreglo handoff 3.2). Tonos extra para 4+ grupos.
const DIM_PALETTE = [
  "var(--color-accent)",
  "var(--color-success)",
  "var(--color-ink-soft)",
  "var(--color-accent-cool)",
  "var(--color-chart-4)",
];

interface DimensionChartProps {
  data: ExperimentDimensions | null;
  loading: boolean;
  /** Toggle del eje de agrupación, renderizado en el header del Panel. */
  headerEnd?: ReactNode;
}

export function DimensionChart({ data, loading, headerEnd }: DimensionChartProps) {
  const { t } = useTranslation();

  const keyLabel = (by: string, key: string): string =>
    by === "mode" ? t("admin.experiment.modeLabel", { mode: key }) : key;

  const { chartData, config, rows } = useMemo(() => {
    if (!data) return { chartData: [], config: {} as ChartConfig, rows: [] };
    const cfg: ChartConfig = {};
    data.rows.forEach((r, i) => {
      cfg[r.key] = {
        label: keyLabel(data.by, r.key),
        color: DIM_PALETTE[i % DIM_PALETTE.length],
      };
    });
    const cd = data.dimensions.map((dim) => ({
      dimension: t(`evaluator.rubric.labels.${dim}` as const),
      ...Object.fromEntries(data.rows.map((r) => [r.key, r.dimensions[dim] ?? null])),
    }));
    return { chartData: cd, config: cfg, rows: data.rows };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyLabel se recrea por render; el memo depende solo de data y t
  }, [data, t]);

  const hasData = rows.length > 0;

  return (
    <Panel
      eyebrow={t("admin.experiment.dimensions.eyebrow")}
      title={t("admin.experiment.dimensions.title")}
      headerEnd={headerEnd}
    >
        {loading ? (
          <Skeleton className="h-65 w-full bg-line-soft" />
        ) : !hasData ? (
          <EmptyState.Inline className="py-6">{t("admin.experiment.empty")}</EmptyState.Inline>
        ) : (
          <>
            <ChartContainer config={config} className="aspect-auto h-65 w-full">
              <BarChart data={chartData} margin={{ left: 8, right: 16, top: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--color-line-soft)" />
                <XAxis
                  dataKey="dimension"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontFamily: "var(--font-mono)", fontSize: 10.5, fill: "var(--color-ink-soft)" }}
                />
                <YAxis
                  domain={[0, SCORE_MAX]}
                  tickLine={false}
                  axisLine={false}
                  width={28}
                  tick={{ fontFamily: "var(--font-mono)", fontSize: 11, fill: "var(--color-ink-mute)" }}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                {/* Color directo de la paleta (no `var(--color-<key>)`): las
                    keys con puntos —p. ej. `gemini-3.5-flash`— romperían el
                    nombre de la CSS var y caerían a negro. */}
                {rows.map((r, i) => (
                  <Bar
                    key={r.key}
                    dataKey={r.key}
                    fill={DIM_PALETTE[i % DIM_PALETTE.length]}
                    radius={[3, 3, 0, 0]}
                  />
                ))}
              </BarChart>
            </ChartContainer>
            <p className="mt-3 font-mono text-xs tracking-wide text-ink-mute">
              {rows
                .map((r) => `${keyLabel(data!.by, r.key)}: ${t("admin.experiment.sampleN", { n: r.n })}`)
                .join("  ·  ")}
            </p>
          </>
        )}
    </Panel>
  );
}
