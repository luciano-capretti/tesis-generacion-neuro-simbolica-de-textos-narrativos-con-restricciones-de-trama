import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/primitives";
import type { AdminBreakdown } from "@/types/api";
import { Panel } from "../../_components/Panel";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · BreakdownSection
// ─────────────────────────────────────────────────────────────────────────────

interface BreakdownSectionProps {
  breakdown: AdminBreakdown | null;
  loading: boolean;
}

const PALETTE = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
];

/** Barras horizontales label · track · valor (`.bk` del handoff). */
function BkBars({ rows }: { rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="grid gap-2.5">
      {rows.map((r, i) => (
        <div key={r.label} className="grid grid-cols-[120px_1fr_56px] items-center gap-3">
          <span className="truncate text-right font-mono text-xs tracking-wide text-ink-soft">
            {r.label}
          </span>
          <span className="h-3.5 overflow-hidden rounded-xs bg-bg-sunk">
            <span
              className="block h-full rounded-xs"
              style={{ width: `${(r.count / max) * 100}%`, background: PALETTE[i % PALETTE.length] }}
            />
          </span>
          <span className="text-right font-mono text-xs text-ink tabular-nums">
            {r.count.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

export function BreakdownSection({ breakdown, loading }: BreakdownSectionProps) {
  const { t } = useTranslation();

  const sourceRows = (breakdown?.by_source ?? []).map((r) => ({ label: r.source, count: r.count }));
  const modelRows = (breakdown?.by_model ?? [])
    .slice(0, 5)
    .map((r) => ({ label: r.model, count: r.count }));

  return (
    <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Panel eyebrow={t("admin.breakdown.eyebrow")} title={t("admin.breakdown.bySource")}>
        {loading ? (
          <Skeleton className="h-45 w-full bg-line-soft" />
        ) : sourceRows.length === 0 ? (
          <EmptyState.Inline className="py-6">{t("admin.breakdown.empty")}</EmptyState.Inline>
        ) : (
          <BkBars rows={sourceRows} />
        )}
      </Panel>

      <Panel eyebrow={t("admin.breakdown.eyebrow")} title={t("admin.breakdown.byModel")}>
        {loading ? (
          <Skeleton className="h-45 w-full bg-line-soft" />
        ) : modelRows.length === 0 ? (
          <EmptyState.Inline className="py-6">{t("admin.breakdown.empty")}</EmptyState.Inline>
        ) : (
          <BkBars rows={modelRows} />
        )}
      </Panel>
    </section>
  );
}
