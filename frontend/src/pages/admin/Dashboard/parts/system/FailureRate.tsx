import { useTranslation } from "react-i18next";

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
import { cn } from "@/lib/cn";
import type { SystemFailures } from "@/api/queries/admin";

import { Panel } from "../../../_components/Panel";
import { TABLE_HEAD_CELL, TABLE_HEAD_ROW, TABLE_ZEBRA } from "../../shared";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · FailureRate
// ─────────────────────────────────────────────────────────────────────────────

interface FailureRateProps {
  data: SystemFailures | null;
  loading: boolean;
}

function ratePill(rate: number): string {
  return cn(
    "tnum inline-flex items-center rounded-sm px-1.5 py-0.5 font-mono text-xs font-medium",
    rate === 0
      ? "text-ink-mute"
      : rate >= 0.1
        ? "bg-danger/12 text-danger"
        : "bg-mark/35 text-accent-ink",
  );
}

export function FailureRate({ data, loading }: FailureRateProps) {
  const { t } = useTranslation();

  return (
    <Panel
      eyebrow={t("admin.system.failures.eyebrow")}
      title={t("admin.system.failures.title")}
      meta={
        data
          ? t("admin.system.failures.summary", {
              rate: Math.round(data.rate * 1000) / 10,
              failed: data.failed,
              total: data.total,
              unknown: data.unknown,
            })
          : undefined
      }
      flushBody
    >
        {loading ? (
          <div className="p-5">
            <Skeleton className="h-32 w-full bg-line-soft" />
          </div>
        ) : !data || data.by_model.length === 0 ? (
          <EmptyState.Inline className="py-6">{t("admin.system.failures.empty")}</EmptyState.Inline>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className={TABLE_HEAD_ROW}>
                <TableHead className={TABLE_HEAD_CELL}>{t("admin.system.failures.model")}</TableHead>
                <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>
                  {t("admin.system.failures.total")}
                </TableHead>
                <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>
                  {t("admin.system.failures.failed")}
                </TableHead>
                <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>
                  {t("admin.system.failures.unknown")}
                </TableHead>
                <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>
                  {t("admin.system.failures.rate")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={TABLE_ZEBRA}>
              {data.by_model.map((r) => (
                <TableRow key={r.model} className="border-line-soft">
                  <TableCell className="font-mono text-xs text-ink-soft">{r.model}</TableCell>
                  <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                    {r.total.toLocaleString()}
                  </TableCell>
                  <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                    {r.failed}
                  </TableCell>
                  <TableCell className="tnum text-right font-mono text-xs text-ink-mute">
                    {r.unknown}
                  </TableCell>
                  <TableCell className="text-right">
                    <span className={ratePill(r.rate)}>{Math.round(r.rate * 1000) / 10}%</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
    </Panel>
  );
}
