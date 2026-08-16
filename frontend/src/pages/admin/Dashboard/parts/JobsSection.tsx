import { useTranslation } from "react-i18next";
import { Activity, CheckCircle2, Clock, XCircle } from "lucide-react";
import { Panel } from "../../_components/Panel";
import type { AdminOverview } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · JobsSection
// ─────────────────────────────────────────────────────────────────────────────

interface JobsSectionProps {
  overview: AdminOverview | null;
  loading: boolean;
}

export function JobsSection({ overview, loading }: JobsSectionProps) {
  const { t } = useTranslation();

  const jobs = [
    {
      label: t("admin.jobs.completed24h"),
      value: overview?.jobs.completed_24h ?? 0,
      icon: CheckCircle2,
      color: "text-success",
    },
    {
      label: t("admin.jobs.queued"),
      value: overview?.jobs.queued ?? 0,
      icon: Clock,
      color: "text-ink-mute",
    },
    {
      label: t("admin.jobs.running"),
      value: overview?.jobs.running ?? 0,
      icon: Activity,
      color: "text-accent-ink",
    },
    {
      label: t("admin.jobs.failed24h"),
      value: overview?.jobs.failed_24h ?? 0,
      icon: XCircle,
      color: "text-danger",
    },
  ];

  return (
    <section className="mt-6">
      <Panel eyebrow={t("admin.jobs.eyebrow")} title={t("admin.jobs.title")} flushBody>
        <div className="grid grid-cols-2 md:grid-cols-4">
          {jobs.map((s) => (
            <div
              key={s.label}
              className="border-r border-line-soft px-5 py-5 last:border-r-0 max-md:even:border-r-0 max-md:[&:nth-child(-n+2)]:border-b max-md:[&:nth-child(-n+2)]:border-line-soft"
            >
              <p
                className={`flex items-center gap-1.5 font-mono text-xs tracking-wider uppercase ${s.color}`}
              >
                <s.icon className="size-3.5" aria-hidden />
                {s.label}
              </p>
              <p
                className="mt-2 font-display text-4xl leading-none font-normal text-ink tabular-nums"
                style={{ letterSpacing: "-0.01em" }}
              >
                {loading ? "—" : s.value}
              </p>
            </div>
          ))}
        </div>
      </Panel>
    </section>
  );
}
