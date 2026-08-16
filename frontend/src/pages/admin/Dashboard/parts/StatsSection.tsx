import { useTranslation } from "react-i18next";
import type { AdminOverview } from "@/types/api";
import { LedgerCell } from "./LedgerCell";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · StatsSection
// ─────────────────────────────────────────────────────────────────────────────

interface StatsSectionProps {
  overview: AdminOverview | null;
  loading: boolean;
  sparks: { users: number[]; generations: number[]; evaluations: number[] };
}

export function StatsSection({ overview, loading, sparks }: StatsSectionProps) {
  const { t } = useTranslation();
  const humanTotal = overview?.evaluations.human_total ?? 0;
  const judgeTotal = overview?.evaluations.judge_total ?? 0;

  return (
    <section className="grid grid-cols-2 overflow-hidden rounded-md border border-line bg-surface md:grid-cols-4">
      <LedgerCell
        label={t("admin.stats.users")}
        value={(overview?.users.total ?? 0).toLocaleString()}
        delta={
          overview && overview.users.total > 0
            ? {
                value: Math.round(
                  (overview.users.new_7d / Math.max(1, overview.users.total)) * 100,
                ),
                positive: (overview?.users.new_7d ?? 0) > 0,
              }
            : null
        }
        hint={t("admin.stats.usersHint", { active: overview?.users.active_30d ?? 0 })}
        loading={loading}
        spark={sparks.users}
      />
      <LedgerCell
        label={t("admin.stats.generations")}
        value={(overview?.generations.total ?? 0).toLocaleString()}
        delta={
          overview && overview.generations.total > 0
            ? {
                value: Math.round(
                  (overview.generations.last_7d / Math.max(1, overview.generations.total)) * 100,
                ),
                positive: (overview?.generations.last_7d ?? 0) > 0,
              }
            : null
        }
        hint={t("admin.stats.generationsHint", { last7d: overview?.generations.last_7d ?? 0 })}
        loading={loading}
        spark={sparks.generations}
      />
      <LedgerCell
        label={t("admin.stats.evaluations")}
        value={(humanTotal + judgeTotal).toLocaleString()}
        delta={null}
        hint={t("admin.stats.evaluationsHint", { human: humanTotal, judge: judgeTotal })}
        loading={loading}
        spark={sparks.evaluations}
      />
      <LedgerCell
        label={t("admin.stats.activeJobs")}
        value={(overview?.jobs.queued ?? 0) + (overview?.jobs.running ?? 0)}
        delta={null}
        hint={t("admin.stats.jobsHint", {
          queued: overview?.jobs.queued ?? 0,
          running: overview?.jobs.running ?? 0,
        })}
        loading={loading}
        tone="cool"
      />
    </section>
  );
}
