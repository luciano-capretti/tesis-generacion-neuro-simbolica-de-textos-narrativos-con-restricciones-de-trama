import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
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
import { cn } from "@/lib/cn";
import { ApiError } from "@/api/client";
import { useAdminPairs } from "@/api/queries/admin";

import { Panel } from "./_components/Panel";
import { TABLE_HEAD_CELL, TABLE_HEAD_ROW, TABLE_ZEBRA } from "./Dashboard/shared";

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN · Pairs
// ─────────────────────────────────────────────────────────────────────────────

function fmt(n: number | null): string {
  return n === null || n === undefined ? "—" : n.toFixed(2);
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function Pairs() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const result = useAdminPairs({ limit: 100 });
  const items = result.data?.items ?? [];
  const total = result.data?.total ?? 0;

  useEffect(() => {
    if (result.error)
      toast.error(
        result.error instanceof ApiError ? result.error.detail : t("admin.pairs.loadError"),
      );
  }, [result.error, t]);

  const numHead = cn(TABLE_HEAD_CELL, "text-right");

  return (
    <Panel
      eyebrow={t("admin.pairs.eyebrow")}
      title={t("admin.pairs.panelTitle")}
      meta={result.isLoading ? t("admin.pairs.loading") : t("admin.pairs.count", { n: total })}
      flushBody
    >
      {result.isLoading ? (
        <div className="p-5">
          <Skeleton className="h-40 w-full bg-line-soft" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState.Inline className="py-6">{t("admin.pairs.empty")}</EmptyState.Inline>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className={TABLE_HEAD_ROW}>
              <TableHead className={TABLE_HEAD_CELL}>{t("admin.pairs.colPairType")}</TableHead>
              <TableHead className={TABLE_HEAD_CELL}>{t("admin.pairs.colPreset")}</TableHead>
              <TableHead className={numHead}>{t("admin.pairs.colJudgeA")}</TableHead>
              <TableHead className={numHead}>{t("admin.pairs.colJudgeB")}</TableHead>
              <TableHead className={numHead}>{t("admin.pairs.colHumanA")}</TableHead>
              <TableHead className={numHead}>{t("admin.pairs.colHumanB")}</TableHead>
              <TableHead className={TABLE_HEAD_CELL}>{t("admin.pairs.colCreatedAt")}</TableHead>
              <TableHead className={cn(TABLE_HEAD_CELL, "text-right")} />
            </TableRow>
          </TableHeader>
          <TableBody className={TABLE_ZEBRA}>
            {items.map((p) => (
              <TableRow
                key={p.id}
                className="cursor-pointer border-line-soft hover:bg-accent-fog"
                onClick={() => navigate(`/admin/pairs/${p.id}`)}
                role="link"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate(`/admin/pairs/${p.id}`);
                  }
                }}
              >
                <TableCell className="font-mono text-xs text-accent-ink">{p.pair_type}</TableCell>
                <TableCell className="font-mono text-xs text-ink-soft">{p.preset_id}</TableCell>
                <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                  {fmt(p.avg_judge_a)}
                </TableCell>
                <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                  {fmt(p.avg_judge_b)}
                </TableCell>
                <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                  {fmt(p.avg_human_a)}
                </TableCell>
                <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                  {fmt(p.avg_human_b)}
                </TableCell>
                <TableCell className="font-mono text-xs text-ink-soft">
                  {fmtDate(p.created_at)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-accent-ink">
                  {t("admin.pairs.colView")} →
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}
