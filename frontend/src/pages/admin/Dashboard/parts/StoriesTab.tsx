import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import { EmptyState } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import type { AdminBreakdown } from "@/types/api";
import {
  useAdminGenerations,
  type AdminGenerationsSortBy,
  type SortDir,
} from "@/api/queries/admin";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

import { Panel } from "../../_components/Panel";
import { TableToolbar } from "../../_components/TableToolbar";
import { PAGE_SIZE, TABLE_HEAD_CELL, TABLE_HEAD_ROW, TABLE_ZEBRA } from "../shared";
import { PaginationBar } from "./PaginationBar";
import { SortableHead } from "./SortableHead";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · StoriesTab
// ─────────────────────────────────────────────────────────────────────────────

interface StoriesTabProps {
  /** Para derivar las opciones de los dropdowns (gen model + mode). */
  breakdown: AdminBreakdown | null;
}

export function StoriesTab({ breakdown }: StoriesTabProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [page, setPage] = useState(0);
  const [genModel, setGenModel] = useState<string>("all");
  const [judgeModel, setJudgeModel] = useState<string>("all");
  const [mode, setMode] = useState<string>("all");
  const [q, setQ] = useState("");
  const qDeb = useDebouncedValue(q, 350);
  const [sortBy, setSortBy] = useState<AdminGenerationsSortBy>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  useEffect(() => {
    setPage(0);
  }, [qDeb]);

  const result = useAdminGenerations({
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
    generationModel: genModel === "all" ? undefined : genModel,
    judgeModel: judgeModel === "all" ? undefined : judgeModel,
    modeId: mode === "all" ? undefined : mode,
    q: qDeb || undefined,
    sortBy,
    sortDir,
  });
  const items = result.data?.items ?? [];
  const total = result.data?.total ?? 0;
  const isLoading = result.isLoading;

  useEffect(() => {
    if (result.error)
      toast.error(
        result.error instanceof ApiError ? result.error.detail : t("admin.storiesLoadError"),
      );
  }, [result.error, t]);

  // Setters que aplican el filtro y resetean la página en el mismo render,
  // así evitamos un fetch extra (cambio de filtro + cambio de page disparaban
  // dos refetch consecutivos).
  const applyGenModel = useCallback((v: string) => {
    setGenModel(v);
    setPage(0);
  }, []);
  const applyJudgeModel = useCallback((v: string) => {
    setJudgeModel(v);
    setPage(0);
  }, []);
  const applyMode = useCallback((v: string) => {
    setMode(v);
    setPage(0);
  }, []);

  const toggleSort = (field: AdminGenerationsSortBy) => {
    if (sortBy === field) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortDir(field === "created_at" || field === "judge_avg" ? "desc" : "asc");
    }
    setPage(0);
  };

  // Listas estables para los dropdowns: solo del breakdown global (no del
  // page actual) para que las opciones no cambien al paginar.
  // Para judgeModel todavía no hay agregado en `breakdown`; lo derivamos
  // del catálogo de modelos disponibles via `options.models`. Como Admin
  // no carga `options`, usamos `by_model` como mejor-aproximación
  // disponible (cubre creadores y, por usar la misma lista, también jueces).
  const genModelOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of breakdown?.by_model ?? []) {
      if (m.model) set.add(m.model);
    }
    return Array.from(set).sort();
  }, [breakdown]);

  const judgeModelOptions = genModelOptions;

  const modeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of breakdown?.by_mode ?? []) {
      if (m.mode_id) set.add(m.mode_id);
    }
    return Array.from(set).sort();
  }, [breakdown]);

  const fmt = (v: number | null | undefined) =>
    v === null || v === undefined ? "—" : Number(v).toFixed(2);

  return (
    <Panel flushBody>
      <TableToolbar
        search={{ value: q, onChange: setQ, placeholder: t("admin.stories.searchPlaceholder") }}
        meta={t("admin.stories.totalLabel", { n: total.toLocaleString() })}
      >
        <Select value={genModel} onValueChange={applyGenModel}>
          <SelectTrigger className="h-9 w-50 border-line bg-bg-sunk font-mono text-xs">
            <SelectValue placeholder={t("admin.stories.filterGen")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("admin.stories.filterGen")}</SelectItem>
            {genModelOptions.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={judgeModel} onValueChange={applyJudgeModel}>
          <SelectTrigger className="h-9 w-50 border-line bg-bg-sunk font-mono text-xs">
            <SelectValue placeholder={t("admin.stories.filterJudge")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("admin.stories.filterJudge")}</SelectItem>
            {judgeModelOptions.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={mode} onValueChange={applyMode}>
          <SelectTrigger className="h-9 w-30 border-line bg-bg-sunk font-mono text-xs">
            <SelectValue placeholder={t("admin.stories.filterMode")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("admin.stories.filterMode")}</SelectItem>
            {modeOptions.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(genModel !== "all" || judgeModel !== "all" || mode !== "all" || q) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setGenModel("all");
              setJudgeModel("all");
              setMode("all");
              setQ("");
              setPage(0);
            }}
            className="h-9 font-mono text-xs tracking-wider uppercase"
          >
            {t("admin.filters.clear")}
          </Button>
        )}
      </TableToolbar>
      {isLoading ? (
        <div className="p-4">
          <Skeleton className="h-32 w-full bg-line-soft" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState.Inline>{t("admin.stories.empty")}</EmptyState.Inline>
      ) : (
        <>
          <Table className="table-fixed">
            <TableHeader>
              <TableRow className={TABLE_HEAD_ROW}>
                <SortableHead<AdminGenerationsSortBy>
                  field="created_at"
                  current={sortBy}
                  dir={sortDir}
                  onChange={toggleSort}
                  className="w-[30%]"
                >
                  {t("admin.stories.headStory")}
                </SortableHead>
                <TableHead className={`${TABLE_HEAD_CELL} w-45`}>
                  {t("admin.stories.headUser")}
                </TableHead>
                <TableHead className={`${TABLE_HEAD_CELL} w-15`}>
                  {t("admin.stories.headMode")}
                </TableHead>
                <SortableHead<AdminGenerationsSortBy>
                  field="generation_model"
                  current={sortBy}
                  dir={sortDir}
                  onChange={toggleSort}
                  className="w-35"
                >
                  {t("admin.stories.headGenModel")}
                </SortableHead>
                <TableHead className={`${TABLE_HEAD_CELL} w-35`}>
                  {t("admin.stories.headJudgeModel")}
                </TableHead>
                <SortableHead<AdminGenerationsSortBy>
                  field="judge_avg"
                  current={sortBy}
                  dir={sortDir}
                  onChange={toggleSort}
                  className="w-50"
                >
                  {t("admin.stories.headJudgeScores")}
                </SortableHead>
                <TableHead className={`${TABLE_HEAD_CELL} w-40`}>
                  {t("admin.stories.headHumanScores")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={TABLE_ZEBRA}>
              {items.map((s) => (
                <TableRow
                  key={s.id}
                  className="cursor-pointer border-line-soft align-top hover:bg-accent-fog"
                  onClick={() => navigate(`/admin/stories/${s.id}`)}
                  role="link"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      navigate(`/admin/stories/${s.id}`);
                    }
                  }}
                >
                  <TableCell>
                    <div className="truncate font-mono text-xs text-ink-soft">{s.run_id}</div>
                    {s.preview && (
                      <div className="mt-1 line-clamp-2 text-xs text-ink-mute">{s.preview}</div>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-ink-soft">
                    {s.user_email ?? (
                      <span className="text-ink-mute">{t("admin.stories.publicUser")}</span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-ink-soft">{s.mode_id ?? "—"}</TableCell>
                  <TableCell className="font-mono text-xs text-ink-soft">
                    {s.generation_model ?? "—"}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-ink-soft">
                    {s.judge_model ?? "—"}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-ink-soft">
                    {s.judge ? (
                      <div className="space-y-0.5">
                        <div>
                          <span className="text-ink-mute">{t("admin.stories.judgeAvg")}:</span>{" "}
                          <span className="tnum text-ink">{fmt(s.judge.average)}</span>
                        </div>
                        <div className="text-xs text-ink-mute">
                          N {fmt(s.judge.novelty)} · S {fmt(s.judge.sensicality)} · P{" "}
                          {fmt(s.judge.pragmaticality)}
                        </div>
                      </div>
                    ) : (
                      <span className="text-ink-mute">{t("admin.stories.noJudge")}</span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-ink-soft">
                    {s.human ? (
                      <div className="space-y-0.5">
                        <div>
                          <span className="text-ink-mute">{t("admin.stories.humanAvg")}:</span>{" "}
                          <span className="tnum text-ink">{fmt(s.human.average)}</span>
                          <span className="ml-1 text-xs text-ink-mute">({s.human_eval_count})</span>
                        </div>
                        {Object.keys(s.human.scores).length > 0 && (
                          <div className="text-xs text-ink-mute">
                            {Object.entries(s.human.scores)
                              .map(([k, v]) => `${k} ${v}`)
                              .join(" · ")}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-ink-mute">{t("admin.stories.noHuman")}</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <PaginationBar
            page={page}
            total={total}
            pageSize={PAGE_SIZE}
            onChange={setPage}
            loading={isLoading}
          />
        </>
      )}
    </Panel>
  );
}
