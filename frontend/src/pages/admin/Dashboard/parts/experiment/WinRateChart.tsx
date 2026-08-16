import { useTranslation } from "react-i18next";

import { EmptyState } from "@/components/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExperimentWinRate } from "@/api/queries/admin";

import { Panel } from "../../../_components/Panel";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · WinRateChart
// ─────────────────────────────────────────────────────────────────────────────

interface WinRateChartProps {
  data: ExperimentWinRate | null;
  loading: boolean;
}

function pct(n: number, total: number): number {
  return total > 0 ? Math.round((n / total) * 100) : 0;
}

/**
 * Win-rate head-to-head por `pair_type`: una barra apilada por par (modo
 * izquierdo · empates · modo derecho) con el porcentaje dentro de cada segmento
 * y los conteos en el pie. Construida con tokens del DS (no recharts).
 */
export function WinRateChart({ data, loading }: WinRateChartProps) {
  const { t } = useTranslation();
  const rows = data?.by_pair_type ?? [];
  const hasData = rows.some((r) => r.total > 0);

  return (
    <Panel
      eyebrow={t("admin.experiment.winRate.eyebrow")}
      title={t("admin.experiment.winRate.title")}
    >
      {loading ? (
        <Skeleton className="h-45 w-full bg-line-soft" />
      ) : !hasData ? (
        <EmptyState.Inline className="py-6">{t("admin.experiment.empty")}</EmptyState.Inline>
      ) : (
        <div className="space-y-5">
          {rows
            .filter((r) => r.total > 0)
            .map((r) => {
              const [left, right] = r.modes;
              const leftWins = r.wins[left] ?? 0;
              const rightWins = r.wins[right] ?? 0;
              const leftPct = pct(leftWins, r.total);
              const tiePct = pct(r.ties, r.total);
              const rightPct = pct(rightWins, r.total);
              return (
                <div key={r.pair_type}>
                  <div className="mb-2 flex items-baseline justify-between font-mono text-xs tracking-wide">
                    <b className="font-medium text-ink">
                      {t("admin.experiment.modeLabel", { mode: left })}
                      <span className="mx-1.5 font-normal text-ink-mute">vs</span>
                      {t("admin.experiment.modeLabel", { mode: right })}
                    </b>
                    <span className="text-ink-mute">{t("admin.experiment.sampleN", { n: r.total })}</span>
                  </div>
                  <div className="flex h-6 gap-0.5 overflow-hidden rounded-sm">
                    <div
                      className="grid place-items-center font-mono text-xs text-white/90"
                      style={{ flexGrow: leftPct, flexBasis: 0, backgroundColor: "var(--color-chart-1)" }}
                    >
                      {leftPct > 0 ? `${leftPct}%` : null}
                    </div>
                    <div
                      className="grid place-items-center bg-bg-sunk font-mono text-xs text-ink-mute"
                      style={{ flexGrow: tiePct, flexBasis: 0 }}
                    >
                      {tiePct > 0 ? `${tiePct}%` : null}
                    </div>
                    <div
                      className="grid place-items-center font-mono text-xs text-white/90"
                      style={{ flexGrow: rightPct, flexBasis: 0, backgroundColor: "var(--color-chart-2)" }}
                    >
                      {rightPct > 0 ? `${rightPct}%` : null}
                    </div>
                  </div>
                  <div className="mt-1.5 flex justify-between font-mono text-xs text-ink-soft">
                    <span>
                      {t("admin.experiment.modeLabel", { mode: left })}: {leftWins}
                      <span className="mx-1.5 text-ink-faint">·</span>
                      {t("admin.experiment.ties")}: {r.ties}
                    </span>
                    <span>
                      {t("admin.experiment.modeLabel", { mode: right })}: {rightWins}
                    </span>
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </Panel>
  );
}
