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
import type { SystemLatency } from "@/api/queries/admin";

import { Panel } from "../../../_components/Panel";
import { formatDuration, TABLE_HEAD_CELL, TABLE_HEAD_ROW, TABLE_ZEBRA } from "../../shared";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · LatencyTable
// ─────────────────────────────────────────────────────────────────────────────

interface LatencyTableProps {
  data: SystemLatency | null;
  loading: boolean;
}

export function LatencyTable({ data, loading }: LatencyTableProps) {
  const { t } = useTranslation();

  return (
    <Panel
      eyebrow={t("admin.system.latency.eyebrow")}
      title={t("admin.system.latency.title")}
      meta={t("admin.system.latency.note")}
      flushBody
    >
        {loading ? (
          <div className="p-5">
            <Skeleton className="h-32 w-full bg-line-soft" />
          </div>
        ) : !data || data.by_model.length === 0 ? (
          <EmptyState.Inline className="py-6">{t("admin.system.latency.empty")}</EmptyState.Inline>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className={TABLE_HEAD_ROW}>
                <TableHead className={TABLE_HEAD_CELL}>{t("admin.system.latency.model")}</TableHead>
                <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>p50</TableHead>
                <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>p95</TableHead>
                <TableHead className={cn(TABLE_HEAD_CELL, "text-right")}>n</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={TABLE_ZEBRA}>
              {data.by_model.map((r) => (
                <TableRow key={r.model} className="border-line-soft">
                  <TableCell className="font-mono text-xs text-ink-soft">{r.model}</TableCell>
                  <TableCell className="tnum text-right font-mono text-xs text-ink">
                    {formatDuration(r.p50_ms)}
                  </TableCell>
                  <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                    {formatDuration(r.p95_ms)}
                  </TableCell>
                  <TableCell className="tnum text-right font-mono text-xs text-ink-mute">
                    {r.n}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
    </Panel>
  );
}
