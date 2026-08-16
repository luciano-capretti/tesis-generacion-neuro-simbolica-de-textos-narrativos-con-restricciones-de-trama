import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { EmptyState } from "@/components/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ApiError } from "@/api/client";
import { useAdminTopEndpoints } from "@/api/queries/admin";
import { cn } from "@/lib/cn";

import { Panel } from "../../_components/Panel";
import { formatDuration, TABLE_HEAD_CELL, TABLE_HEAD_ROW, TABLE_ZEBRA } from "../shared";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · EndpointsTab
// ─────────────────────────────────────────────────────────────────────────────

export function EndpointsTab() {
  const { t } = useTranslation();
  const result = useAdminTopEndpoints(24, 10);
  const topEndpoints = result.data?.items ?? [];
  const isLoading = result.isLoading;

  useEffect(() => {
    if (result.error)
      toast.error(result.error instanceof ApiError ? result.error.detail : t("admin.loadError"));
  }, [result.error, t]);

  return (
    <Panel
      eyebrow={t("admin.topEndpoints.eyebrow")}
      title={t("admin.topEndpoints.title")}
      flushBody
    >
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-32 w-full bg-line-soft" />
        </div>
      ) : topEndpoints.length === 0 ? (
        <EmptyState.Inline>{t("admin.topEndpoints.empty")}</EmptyState.Inline>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className={TABLE_HEAD_ROW}>
              <TableHead className={TABLE_HEAD_CELL}>{t("admin.topEndpoints.headPath")}</TableHead>
              <TableHead className={cn(TABLE_HEAD_CELL, "w-25 text-right")}>
                {t("admin.topEndpoints.headCount")}
              </TableHead>
              <TableHead className={cn(TABLE_HEAD_CELL, "w-30 text-right")}>
                {t("admin.topEndpoints.headAvg")}
              </TableHead>
              <TableHead className={cn(TABLE_HEAD_CELL, "w-22.5 text-right")}>
                {t("admin.topEndpoints.headErrors")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className={TABLE_ZEBRA}>
            {topEndpoints.map((ep) => {
              const avg = Math.round(ep.avg_duration_ms);
              const errRate = ep.count > 0 ? ep.errors / ep.count : 0;
              return (
                <TableRow key={ep.path} className="border-line-soft">
                  <TableCell className="font-mono text-xs text-ink-soft">{ep.path}</TableCell>
                  <TableCell className="tnum text-right font-mono text-xs text-ink">
                    {ep.count.toLocaleString()}
                  </TableCell>
                  <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                    {formatDuration(avg)}
                  </TableCell>
                  <TableCell className="text-right">
                    <span
                      className={cn(
                        "tnum inline-flex items-center rounded-sm px-1.5 py-0.5 font-mono text-xs font-medium",
                        ep.errors === 0
                          ? "text-ink-mute"
                          : errRate >= 0.2
                            ? "bg-danger/12 text-danger"
                            : "bg-mark/35 text-accent-ink",
                      )}
                    >
                      {ep.errors}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}
