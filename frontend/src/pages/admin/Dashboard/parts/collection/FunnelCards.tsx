import { useTranslation } from "react-i18next";

import { EmptyState } from "@/components/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import type { CollectionFunnel } from "@/api/queries/admin";

import { LedgerCell } from "../LedgerCell";
import { Panel } from "../../../_components/Panel";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · FunnelCards
// ─────────────────────────────────────────────────────────────────────────────

interface FunnelProps {
  data: CollectionFunnel | null;
  loading: boolean;
}

/** Ledger de KPIs del embudo (creados / evaluados / pendientes / conversión). */
export function FunnelLedger({ data, loading }: FunnelProps) {
  const { t } = useTranslation();
  const pct = data ? Math.round(data.conversion * 100) : 0;

  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-md border border-line bg-surface md:grid-cols-4">
      <LedgerCell
        label={t("admin.collection.funnel.created")}
        value={data?.created ?? 0}
        delta={null}
        hint={t("admin.collection.funnel.createdHint")}
        loading={loading}
      />
      <LedgerCell
        label={t("admin.collection.funnel.evaluated")}
        value={data?.evaluated ?? 0}
        delta={null}
        hint={t("admin.collection.funnel.evaluatedHint")}
        loading={loading}
        tone="cool"
      />
      <LedgerCell
        label={t("admin.collection.funnel.pending")}
        value={data?.pending ?? 0}
        delta={null}
        hint={t("admin.collection.funnel.pendingHint")}
        loading={loading}
      />
      <LedgerCell
        label={t("admin.collection.funnel.conversion")}
        value={`${pct}%`}
        delta={null}
        hint={t("admin.collection.funnel.conversionHint")}
        loading={loading}
        tone="cool"
      />
    </div>
  );
}

/** Panel "Por tipo de par" con las barras de conversión por pair_type. */
export function FunnelByPairType({ data, loading }: FunnelProps) {
  const { t } = useTranslation();
  return (
    <Panel
      eyebrow={t("admin.collection.funnel.eyebrow")}
      title={t("admin.collection.funnel.byPairType")}
      className="h-full"
    >
      {loading ? (
        <Skeleton className="h-24 w-full bg-line-soft" />
      ) : !data || data.by_pair_type.length === 0 ? (
        <EmptyState.Inline className="py-6">{t("admin.collection.empty")}</EmptyState.Inline>
      ) : (
        <div className="space-y-4">
          {data.by_pair_type.map((r) => {
            const ratio = r.created > 0 ? r.evaluated / r.created : 0;
            return (
              <div key={r.pair_type}>
                <div className="mb-1.5 flex items-baseline justify-between font-mono text-xs text-ink-soft">
                  <span className="tracking-wide">{r.pair_type}</span>
                  <span className="tnum text-xs text-ink-mute">
                    {r.evaluated} / {r.created} ({Math.round(ratio * 100)}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-sm bg-bg-sunk">
                  <div
                    className="h-full rounded-sm"
                    style={{ width: `${ratio * 100}%`, backgroundColor: "var(--color-chart-2)" }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
