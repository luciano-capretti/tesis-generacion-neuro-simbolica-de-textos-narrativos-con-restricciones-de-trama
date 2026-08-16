import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  ClipboardList,
  FlaskConical,
  GitCompareArrows,
  LayoutDashboard,
  RefreshCw,
  Scale,
  Server,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { ApiError } from "@/api/client";
import { qk } from "@/api/keys";
import { useAdminBreakdown, useAdminOverview, useAdminTimeseries } from "@/api/queries/admin";
import { cn } from "@/lib/cn";

import { NAV_LIST, NAV_TRIGGER, RANGE_DAYS, RANGE_OPTIONS, type RangeKey } from "./shared";
import { StatsSection } from "./parts/StatsSection";
import { TimeSeriesSection } from "./parts/TimeSeriesSection";
import { BreakdownSection } from "./parts/BreakdownSection";
import { JobsSection } from "./parts/JobsSection";
import { ExperimentTab } from "./parts/ExperimentTab";
import { CollectionTab } from "./parts/CollectionTab";
import { SystemTab } from "./parts/SystemTab";
import { UsersTab } from "./parts/UsersTab";
import { StoriesTab } from "./parts/StoriesTab";
import Pairs from "../Pairs";
import EvaluatorBalance from "../EvaluatorBalance";

const TAB_VALUES = [
  "summary",
  "experiment",
  "collection",
  "system",
  "users",
  "stories",
  "pairs",
  "balance",
] as const;
type DashboardTab = (typeof TAB_VALUES)[number];

function isTab(v: string | null): v is DashboardTab {
  return v != null && (TAB_VALUES as readonly string[]).includes(v);
}

export default function Dashboard() {
  const { t } = useTranslation();
  const qc = useQueryClient();

  // Pulse para drilldown UsersTab → Actividad (dentro del tab Sistema).
  const [activityPulse, setActivityPulse] = useState<string | null>(null);

  // El tab activo vive en la URL (`?tab=`) para habilitar deep-links y los
  // redirects de las rutas viejas (/admin/pairs, /admin/evaluator-balance).
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: DashboardTab = isTab(searchParams.get("tab"))
    ? (searchParams.get("tab") as DashboardTab)
    : "summary";
  const setActiveTab = (tab: DashboardTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === "summary") next.delete("tab");
        else next.set("tab", tab);
        return next;
      },
      { replace: false },
    );
  };

  const rangeParam = searchParams.get("range");
  const range: RangeKey = (RANGE_OPTIONS as readonly string[]).includes(rangeParam ?? "")
    ? (rangeParam as RangeKey)
    : "30d";
  const days = RANGE_DAYS[range];
  const rangeLabel = t(`admin.range.days${days}` as const);
  const setRange = (r: RangeKey) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (r === "30d") next.delete("range");
        else next.set("range", r);
        return next;
      },
      { replace: true },
    );

  // ── TanStack Query — header (overview + timeseries + breakdown). ───────────
  const overviewQ = useAdminOverview();
  const seriesQ = useAdminTimeseries(days);
  const breakdownQ = useAdminBreakdown();

  const overview = overviewQ.data ?? null;
  const series = seriesQ.data ?? null;
  const breakdown = breakdownQ.data ?? null;

  const loading = overviewQ.isLoading || seriesQ.isLoading || breakdownQ.isLoading;
  const refreshing =
    !loading && (overviewQ.isFetching || seriesQ.isFetching || breakdownQ.isFetching);

  useEffect(() => {
    const err = overviewQ.error ?? seriesQ.error ?? breakdownQ.error;
    if (err) toast.error(err instanceof ApiError ? err.detail : t("admin.loadError"));
  }, [overviewQ.error, seriesQ.error, breakdownQ.error, t]);

  const sparks = useMemo(() => {
    const take = (pts: { count: number }[] | undefined) =>
      (pts ?? []).slice(-14).map((p) => p.count);
    const evalPts =
      series?.human_evaluations && series?.judge_evaluations
        ? series.human_evaluations.map((p, i) => ({
            count: p.count + (series.judge_evaluations[i]?.count ?? 0),
          }))
        : [];
    return {
      users: take(series?.new_users),
      generations: take(series?.generations),
      evaluations: take(evalPts),
    };
  }, [series]);

  const handleRefresh = () => {
    void qc.invalidateQueries({ queryKey: qk.admin.all() });
  };

  const handleDrilldownFromUser = (email: string) => {
    setActivityPulse(email);
    setActiveTab("system");
  };

  return (
    <>
      <header className="relative mb-8 border-b-2 border-ink pb-5">
        <span aria-hidden className="absolute -bottom-0.5 left-0 h-0.5 w-20 bg-accent" />
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-3 flex items-center gap-3 font-mono text-xs tracking-eyebrow text-ink-mute uppercase">
              <span className="inline-block h-px w-6 bg-accent" aria-hidden />
              {t("admin.eyebrow")}
            </p>
            <h1
              className="font-display text-5xl leading-none font-normal text-ink"
              style={{ letterSpacing: "-0.022em" }}
            >
              {t("admin.titlePart1")}{" "}
              <em className="text-accent-ink italic">{t("admin.titlePart2")}</em>
            </h1>
            <p className="mt-3 max-w-[52ch] font-serif text-base leading-normal text-ink-soft">
              {t("admin.lead")}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs tracking-caps text-ink-mute uppercase">
              <span className="size-1.5 rounded-full bg-success" aria-hidden />
              {t("admin.live")}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={refreshing || loading}
              className="h-9 gap-2 font-mono text-xs tracking-wider uppercase"
            >
              <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden />
              {t("admin.refresh")}
            </Button>
          </div>
        </div>
      </header>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as DashboardTab)}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <TabsList className={NAV_LIST}>
            <TabsTrigger value="summary" className={NAV_TRIGGER}>
              <LayoutDashboard className="size-3.5" aria-hidden />
              {t("admin.tabs.summary")}
            </TabsTrigger>
            <TabsTrigger value="experiment" className={NAV_TRIGGER}>
              <FlaskConical className="size-3.5" aria-hidden />
              {t("admin.tabs.experiment")}
            </TabsTrigger>
            <TabsTrigger value="collection" className={NAV_TRIGGER}>
              <ClipboardList className="size-3.5" aria-hidden />
              {t("admin.tabs.collection")}
            </TabsTrigger>
            <TabsTrigger value="system" className={NAV_TRIGGER}>
              <Server className="size-3.5" aria-hidden />
              {t("admin.tabs.system")}
            </TabsTrigger>
            <TabsTrigger value="users" className={NAV_TRIGGER}>
              <Users className="size-3.5" aria-hidden />
              {t("admin.tabs.users")}
            </TabsTrigger>
            <TabsTrigger value="stories" className={NAV_TRIGGER}>
              <BookOpen className="size-3.5" aria-hidden />
              {t("admin.tabs.stories")}
            </TabsTrigger>
            <TabsTrigger value="pairs" className={NAV_TRIGGER}>
              <GitCompareArrows className="size-3.5" aria-hidden />
              {t("admin.tabs.pairs")}
            </TabsTrigger>
            <TabsTrigger value="balance" className={NAV_TRIGGER}>
              <Scale className="size-3.5" aria-hidden />
              {t("admin.tabs.balance")}
            </TabsTrigger>
          </TabsList>
          <Tabs value={range} onValueChange={(v) => setRange(v as RangeKey)}>
            <TabsList className={NAV_LIST}>
              {RANGE_OPTIONS.map((r) => (
                <TabsTrigger key={r} value={r} className={NAV_TRIGGER}>
                  {t(`admin.range.${r}` as const)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <TabsContent value="summary" className="mt-6">
          <StatsSection overview={overview} loading={loading} sparks={sparks} />
          <TimeSeriesSection series={series} loading={loading} days={days} rangeLabel={rangeLabel} />
          <BreakdownSection breakdown={breakdown} loading={loading} />
          <JobsSection overview={overview} loading={loading} />
        </TabsContent>

        <TabsContent value="experiment" className="mt-6">
          <ExperimentTab />
        </TabsContent>

        <TabsContent value="collection" className="mt-6">
          <CollectionTab />
        </TabsContent>

        <TabsContent value="system" className="mt-6">
          <SystemTab
            activityActive={activeTab === "system"}
            activityPulse={activityPulse}
            onActivityPulseConsumed={() => setActivityPulse(null)}
          />
        </TabsContent>

        <TabsContent value="users" className="mt-6">
          <UsersTab onRequestActivityDrilldown={handleDrilldownFromUser} />
        </TabsContent>

        <TabsContent value="stories" className="mt-6">
          <StoriesTab breakdown={breakdown} />
        </TabsContent>

        <TabsContent value="pairs" className="mt-6">
          <Pairs />
        </TabsContent>

        <TabsContent value="balance" className="mt-6">
          <EvaluatorBalance />
        </TabsContent>
      </Tabs>
    </>
  );
}
