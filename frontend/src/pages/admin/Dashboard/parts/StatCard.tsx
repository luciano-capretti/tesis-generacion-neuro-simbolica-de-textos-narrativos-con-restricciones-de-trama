import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { ElementType } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { Sparkline } from "./Sparkline";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · StatCard
// ─────────────────────────────────────────────────────────────────────────────

export function StatCard({
  label,
  value,
  delta,
  icon: Icon,
  hint,
  loading,
  spark,
  tone = "warm",
}: {
  label: string;
  value: string | number;
  delta: { value: number; positive?: boolean } | null;
  icon: ElementType;
  hint: string;
  loading?: boolean;
  /** Serie corta (14 últimos puntos aprox) para el sparkline inline. */
  spark?: number[];
  /** `cool` usa esmeralda para KPIs "live" (jobs activos, etc.). */
  tone?: "warm" | "cool";
}) {
  return (
    <Card
      className={cn(
        "relative overflow-hidden border-line bg-surface",
        "shadow-sm transition",
        "duration-[var(--dur-base)] ease-smooth",
        "hover:-translate-y-px hover:border-ink-faint hover:shadow-md",
        "motion-reduce:hover:translate-y-0",
      )}
    >
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
        <div className="flex flex-col gap-1">
          <CardDescription className="font-mono text-xs tracking-caps text-ink-mute uppercase">
            {label}
          </CardDescription>
          {loading ? (
            <Skeleton className="h-10 w-24 bg-line-soft" />
          ) : (
            <CardTitle
              className="font-display text-4xl leading-none font-normal text-ink"
              style={{ letterSpacing: "-0.02em" }}
            >
              {value}
            </CardTitle>
          )}
        </div>
        <div
          className={cn(
            "flex size-9 items-center justify-center rounded-sm border border-line bg-bg-sunk",
            tone === "cool" ? "text-accent-cool-ink" : "text-accent-ink",
          )}
        >
          <Icon className="size-4" aria-hidden />
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="flex items-center gap-2 text-xs">
          {delta ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-xs px-1.5 py-0.5 font-mono text-xs tracking-wide",
                delta.positive
                  ? "bg-accent-cool/14 text-accent-cool-ink"
                  : "bg-danger/12 text-danger",
              )}
            >
              {delta.positive ? (
                <ArrowUpRight className="size-3" aria-hidden />
              ) : (
                <ArrowDownRight className="size-3" aria-hidden />
              )}
              {delta.positive ? "+" : ""}
              {delta.value}%
            </span>
          ) : null}
          <span className="truncate text-ink-mute">{hint}</span>
        </div>
        {spark && spark.length > 0 && !loading ? (
          <div className="mt-3">
            <Sparkline data={spark} tone={tone} width={120} height={28} />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
