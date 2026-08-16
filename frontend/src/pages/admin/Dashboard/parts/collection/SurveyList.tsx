import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/api/client";
import { ROUTES } from "@/lib/constants/routes";
import { useAdminCollectionSurveys, type SurveyItem } from "@/api/queries/admin";

import { PaginationBar } from "../PaginationBar";
import { Panel } from "../../../_components/Panel";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · SurveyList
// ─────────────────────────────────────────────────────────────────────────────

const PAGE_SIZE = 10;

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-[112px_1fr] gap-3 text-sm">
      <span className="pt-0.5 font-mono text-xxs tracking-widest text-ink-mute uppercase">
        {label}
      </span>
      <span className="font-serif text-ink italic">{value}</span>
    </div>
  );
}

export function SurveyList() {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const q = useAdminCollectionSurveys({ limit: PAGE_SIZE, offset: page * PAGE_SIZE });

  useEffect(() => {
    if (q.error) toast.error(q.error instanceof ApiError ? q.error.detail : t("admin.loadError"));
  }, [q.error, t]);

  const items: SurveyItem[] = q.data?.items ?? [];
  const total = q.data?.total ?? 0;

  return (
    <Panel
      eyebrow={t("admin.collection.surveys.eyebrow")}
      title={t("admin.collection.surveys.title")}
      meta={total > 0 ? t("admin.collection.surveys.count", { n: total }) : undefined}
      flushBody
    >
      {q.isLoading ? (
        <div className="p-5">
          <Skeleton className="h-40 w-full bg-line-soft" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState.Inline className="py-6">
          {t("admin.collection.surveys.empty")}
        </EmptyState.Inline>
      ) : (
        <>
          <ul className="divide-y divide-line-soft">
            {items.map((s) => {
              const hasComments = Boolean(s.liked || s.disliked || s.comments);
              return (
                <li key={s.pair_id} className="space-y-2 px-5 py-4">
                  <div className="flex items-center justify-between font-mono text-xs tracking-wide text-ink-mute">
                    <Link
                      to={ROUTES.admin.pairDetail(s.pair_id)}
                      className="text-accent-ink underline-offset-2 hover:underline"
                    >
                      {s.pair_type} · {s.pair_id.slice(0, 8)}
                    </Link>
                    {s.submitted_at ? (
                      <span className="tnum text-ink-faint">
                        {new Date(s.submitted_at).toLocaleString()}
                      </span>
                    ) : null}
                  </div>
                  {hasComments ? (
                    <div className="space-y-1">
                      <Field label={t("admin.collection.surveys.liked")} value={s.liked} />
                      <Field label={t("admin.collection.surveys.disliked")} value={s.disliked} />
                      <Field label={t("admin.collection.surveys.comments")} value={s.comments} />
                    </div>
                  ) : (
                    <p className="font-mono text-xs text-ink-faint italic">
                      {t("admin.collection.surveys.noComments")}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <PaginationBar
            page={page}
            total={total}
            pageSize={PAGE_SIZE}
            onChange={setPage}
            loading={q.isFetching}
          />
        </>
      )}
    </Panel>
  );
}
