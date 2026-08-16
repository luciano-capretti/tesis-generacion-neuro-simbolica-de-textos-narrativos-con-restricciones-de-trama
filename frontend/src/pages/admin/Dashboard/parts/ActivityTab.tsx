import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Link } from "react-router-dom";

import { EmptyState, Tag } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/api/client";
import {
  useAdminRecentActivity,
  type AdminActivitySortBy,
  type SortDir,
} from "@/api/queries/admin";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { cn } from "@/lib/cn";

import { Panel } from "../../_components/Panel";
import { TableToolbar } from "../../_components/TableToolbar";
import {
  extractGenerationIdFromPath,
  formatDuration,
  METHOD_OPTIONS,
  PAGE_SIZE,
  POLL_INTERVAL_MS,
  STATUS_OPTIONS,
  TABLE_HEAD_ROW,
  TABLE_ZEBRA,
  type StatusClass,
} from "../shared";
import { PaginationBar } from "./PaginationBar";
import { SortableHead } from "./SortableHead";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · ActivityTab
// ─────────────────────────────────────────────────────────────────────────────

interface ActivityTabProps {
  /** `true` cuando la tab está visible — activa polling silencioso. */
  active: boolean;
  /**
   * Empuja una query (email) al filtro de activity desde otra tab (drilldown
   * desde UsersTab). Cuando cambia a string no-vacío, ActivityTab resetea
   * filtros + page, aplica la query, y avisa via `onPulseConsumed`.
   */
  pulseQuery?: string | null;
  onPulseConsumed?: () => void;
}

export function ActivityTab({ active, pulseQuery, onPulseConsumed }: ActivityTabProps) {
  const { t } = useTranslation();

  const [page, setPage] = useState(0);
  const [method, setMethod] = useState<string>("all");
  const [status, setStatus] = useState<StatusClass | "all">("all");
  const [q, setQ] = useState("");
  const qDeb = useDebouncedValue(q, 350);
  const [sortBy, setSortBy] = useState<AdminActivitySortBy>("ts");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Consumir pulse de drilldown (UsersTab → ActivityTab via parent).
  useEffect(() => {
    if (!pulseQuery) return;
    setQ(pulseQuery);
    setMethod("all");
    setStatus("all");
    setPage(0);
    onPulseConsumed?.();
  }, [pulseQuery, onPulseConsumed]);

  // Reset page al cambiar filtros o sort (no al cambiar page).
  useEffect(() => {
    setPage(0);
  }, [method, status, qDeb, sortBy, sortDir]);

  const result = useAdminRecentActivity(
    {
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      method: method === "all" ? undefined : method,
      statusClass: status === "all" ? undefined : status,
      q: qDeb || undefined,
      sortBy,
      sortDir,
    },
    {
      refetchInterval: active ? POLL_INTERVAL_MS : false,
      refetchIntervalInBackground: false,
    },
  );
  const items = result.data?.items ?? [];
  const total = result.data?.total ?? 0;
  const isLoading = result.isLoading;

  useEffect(() => {
    if (result.error)
      toast.error(
        result.error instanceof ApiError ? result.error.detail : t("admin.activityLoadError"),
      );
  }, [result.error, t]);

  const toggleSort = (field: AdminActivitySortBy) => {
    if (sortBy === field) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortDir(field === "ts" || field === "duration" || field === "status" ? "desc" : "asc");
    }
  };

  return (
    <Panel
      eyebrow={t("admin.activity.eyebrow")}
      title={t("admin.activity.title")}
      flushBody
    >
      <TableToolbar
        search={{
          value: q,
          onChange: setQ,
          placeholder: t("admin.filters.activityPlaceholder"),
        }}
      >
        <Select value={method} onValueChange={(v) => setMethod(v)}>
          <SelectTrigger className="h-9 w-32.5 border-line bg-bg-sunk font-mono text-xs tracking-wider uppercase">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("admin.filters.all")}</SelectItem>
            {METHOD_OPTIONS.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as StatusClass | "all")}>
          <SelectTrigger className="h-9 w-32.5 border-line bg-bg-sunk font-mono text-xs tracking-wider uppercase">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("admin.filters.status")}</SelectItem>
            {STATUS_OPTIONS.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(method !== "all" || status !== "all" || q) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setMethod("all");
              setStatus("all");
              setQ("");
            }}
            className="h-9 font-mono text-xs tracking-wider uppercase"
          >
            {t("admin.filters.clear")}
          </Button>
        )}
      </TableToolbar>
      <Table>
        <TableHeader>
          <TableRow className={TABLE_HEAD_ROW}>
            <SortableHead<AdminActivitySortBy>
              field="ts"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
              className="w-40"
            >
              {t("admin.activity.headTimestamp")}
            </SortableHead>
            <SortableHead<AdminActivitySortBy>
              field="email"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
            >
              {t("admin.activity.headUser")}
            </SortableHead>
            <SortableHead<AdminActivitySortBy>
              field="method"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
              className="w-20"
            >
              {t("admin.activity.headMethod")}
            </SortableHead>
            <SortableHead<AdminActivitySortBy>
              field="path"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
            >
              {t("admin.activity.headPath")}
            </SortableHead>
            <SortableHead<AdminActivitySortBy>
              field="status"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
              className="w-20"
              align="right"
            >
              {t("admin.activity.headStatus")}
            </SortableHead>
            <SortableHead<AdminActivitySortBy>
              field="duration"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
              className="w-25"
              align="right"
            >
              {t("admin.activity.headDuration")}
            </SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody className={TABLE_ZEBRA}>
          {isLoading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <TableRow key={i} className="border-line-soft">
                <TableCell colSpan={6}>
                  <Skeleton className="h-5 w-full bg-line-soft" />
                </TableCell>
              </TableRow>
            ))
          ) : items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="py-0">
                <EmptyState.Inline>{t("admin.activity.empty")}</EmptyState.Inline>
              </TableCell>
            </TableRow>
          ) : (
            items.map((r) => {
              const ok = r.status >= 200 && r.status < 400;
              return (
                <TableRow key={r.id} className="border-line-soft">
                  <TableCell className="font-mono text-xs text-ink-soft">
                    {r.ts ? new Date(r.ts).toLocaleString() : "—"}
                  </TableCell>
                  <TableCell className="text-sm text-ink">{r.email}</TableCell>
                  <TableCell>
                    <Tag className="border bg-transparent px-2.5 font-mono text-xs tracking-wider text-ink-soft">
                      {r.method}
                    </Tag>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-ink-soft">
                    {(() => {
                      const genId = extractGenerationIdFromPath(r.path);
                      return genId ? (
                        <Link
                          to={`/mis-generaciones/${genId}`}
                          className="underline decoration-line underline-offset-2 hover:text-ink hover:decoration-ink"
                          title={t("admin.activity.openGeneration")}
                        >
                          {r.path}
                        </Link>
                      ) : (
                        r.path
                      );
                    })()}
                  </TableCell>
                  <TableCell className="text-right">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-sm px-1.5 py-0.5 font-mono text-xs font-medium",
                        ok
                          ? "bg-success/12 text-success"
                          : "bg-danger/12 text-danger",
                      )}
                    >
                      {r.status}
                    </span>
                  </TableCell>
                  <TableCell className="tnum text-right font-mono text-xs text-ink-soft">
                    {formatDuration(r.duration_ms)}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
      <PaginationBar
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        onChange={setPage}
        loading={isLoading}
      />
    </Panel>
  );
}
