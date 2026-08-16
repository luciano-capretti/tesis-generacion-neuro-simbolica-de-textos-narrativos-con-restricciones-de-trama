import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Skeleton } from "@/components";
import { Tag } from "@/components/primitives";
import { ContributionHeatmap } from "@/components/ContributionHeatmap";
import { Shelf } from "@/components/library/Shelf";
import { ShelfSkeleton } from "@/components/library/ShelfSkeleton";
import { ApiError } from "@/api/client";
import { useAdminUserGenerations, useAdminUserSummary } from "@/api/queries/admin";

import { DetailHeader } from "./_components/DetailHeader";
import { Panel } from "./_components/Panel";

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN · UserDetail
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Detalle de usuario para admin (`/admin/users/:userId`): header editorial con
 * los counts en la meta, heatmap de contribuciones, estantería con todos sus
 * cuentos, evaluaciones recientes y actividad reciente del API.
 */
export default function UserDetail() {
  const { t, i18n } = useTranslation();
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();

  const summaryQ = useAdminUserSummary(userId ?? "");
  const generationsQ = useAdminUserGenerations(userId ?? "", { limit: 500 });

  const summary = summaryQ.data ?? null;
  const summaryLoading = summaryQ.isLoading;
  const generations = generationsQ.data?.items ?? [];
  const generationsTotal = generationsQ.data?.total ?? 0;
  const generationsLoading = generationsQ.isLoading;

  useEffect(() => {
    if (!summaryQ.error) return;
    toast.error(
      summaryQ.error instanceof ApiError ? summaryQ.error.detail : t("admin.usersLoadError"),
    );
    navigate("/admin?tab=users", { replace: true });
  }, [summaryQ.error, navigate, t]);

  const dateFmt = new Intl.DateTimeFormat(i18n.language, { dateStyle: "long" });

  return (
    <>
      <DetailHeader
        backTo="/admin?tab=users"
        backLabel={t("admin.backToList")}
        title={
          <>
            {summary?.user.display_name || summary?.user.email || "—"}{" "}
            <em>· {t("admin.userDetailEyebrow")}</em>
            {summary?.user.is_admin ? (
              <Tag tone="solid" shape="pill" className="ml-2 align-middle font-mono text-xs">
                {t("admin.users.roleAdmin")}
              </Tag>
            ) : null}
          </>
        }
        meta={
          <>
            <span>{summary?.user.email ?? "—"}</span>
            {summary?.user.joined_at ? (
              <span>
                {t("admin.userDetailJoined")}{" "}
                <b>{dateFmt.format(new Date(summary.user.joined_at))}</b>
              </span>
            ) : null}
            {summary ? (
              <>
                <span>
                  <b>{summary.counts.generations}</b> {t("admin.drilldown.generations")}
                </span>
                <span>
                  <b>{summary.counts.human_evaluations}</b> {t("admin.drilldown.humanEvals")}
                </span>
                <span>
                  <b>{summary.counts.judge_evaluations}</b> {t("admin.drilldown.judgeEvals")}
                </span>
              </>
            ) : null}
          </>
        }
      />

      <div className="space-y-6">
        <Panel
          eyebrow={t("admin.userDetailContribEyebrow")}
          title={t("admin.userDetailContribTitle")}
        >
          {summaryLoading ? (
            <Skeleton className="h-50 w-full bg-line-soft" />
          ) : summary ? (
            <ContributionHeatmap data={summary.activity_heatmap ?? []} />
          ) : null}
        </Panel>

        <Panel
          eyebrow={t("admin.userDetailShelfEyebrow")}
          title={<em>{t("admin.userDetailShelfTitle")}</em>}
          meta={t("admin.userDetailShelfCount", { n: generationsTotal })}
        >
          {generationsLoading ? (
            <ShelfSkeleton />
          ) : generations.length === 0 ? (
            <p className="font-serif text-sm text-ink-mute italic">
              {t("admin.userDetailNoBooks")}
            </p>
          ) : (
            <Shelf items={generations} total={generationsTotal} />
          )}
        </Panel>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel eyebrow={t("admin.drilldown.lastEvaluations")} title={t("admin.drilldown.recent")}>
            {summaryLoading ? (
              <Skeleton className="h-24 w-full bg-line-soft" />
            ) : summary && summary.evaluations.length > 0 ? (
              <ul className="flex flex-col divide-y divide-line-soft">
                {summary.evaluations.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 font-mono text-xs text-ink-soft"
                  >
                    <span className="min-w-0 truncate">{e.run_id ?? "—"}</span>
                    <span className="text-ink-mute">
                      {e.created_at ? dateFmt.format(new Date(e.created_at)) : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-serif text-sm text-ink-mute italic">
                {t("admin.drilldown.noEvaluations")}
              </p>
            )}
          </Panel>

          <Panel eyebrow={t("admin.drilldown.lastActivity")} title={t("admin.drilldown.apiRecent")}>
            {summaryLoading ? (
              <Skeleton className="h-32 w-full bg-line-soft" />
            ) : summary && summary.recent_activity.length > 0 ? (
              <ul className="flex flex-col divide-y divide-line-soft font-mono text-xs">
                {summary.recent_activity.map((r) => {
                  const ok = r.status >= 200 && r.status < 400;
                  return (
                    <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1.5">
                      <span className="shrink-0 text-ink-mute">
                        {r.ts ? new Date(r.ts).toLocaleTimeString(i18n.language) : "—"}
                      </span>
                      <span className="shrink-0 font-medium text-ink-soft">{r.method}</span>
                      <span className="min-w-0 flex-1 truncate text-ink">{r.path}</span>
                      <span className={`shrink-0 ${ok ? "text-success" : "text-danger"}`}>
                        {r.status}
                      </span>
                      {r.duration_ms != null ? (
                        <span className="shrink-0 text-ink-mute">{r.duration_ms}ms</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="font-serif text-sm text-ink-mute italic">
                {t("admin.drilldown.noActivity")}
              </p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
