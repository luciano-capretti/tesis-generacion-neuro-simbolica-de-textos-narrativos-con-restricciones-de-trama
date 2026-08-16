import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { Sparkline } from "./Sparkline";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · LedgerCell
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Celda del ledger de KPIs del admin v2 (`.ledger > div` del handoff): label
 * mono + número display grande + línea de delta/hint + sparkline de línea
 * absoluto abajo a la derecha. Las celdas van conectadas por borde dentro del
 * grid de `StatsSection`.
 */
export function LedgerCell({
  label,
  value,
  delta,
  hint,
  loading,
  spark,
  tone = "warm",
}: {
  label: string;
  value: string | number;
  delta: { value: number; positive?: boolean } | null;
  hint: string;
  loading?: boolean;
  /** Serie corta (14 últimos puntos aprox) para el sparkline inline. */
  spark?: number[];
  /** `cool` usa esmeralda para KPIs "live" (jobs activos, etc.). */
  tone?: "warm" | "cool";
}) {
  return (
    <div className="relative grid grid-rows-[auto_1fr_auto] gap-2 border-r border-line-soft px-5 pt-5 pb-4 last:border-r-0 max-md:even:border-r-0 max-md:[&:nth-child(-n+2)]:border-b max-md:[&:nth-child(-n+2)]:border-line-soft">
      <span className="font-mono text-xs tracking-eyebrow text-ink-mute uppercase">{label}</span>
      {loading ? (
        <Skeleton className="h-11 w-24 bg-line-soft" />
      ) : (
        <span
          className="font-display text-5xl leading-none font-normal text-ink tabular-nums"
          style={{ letterSpacing: "-0.02em" }}
        >
          {value}
        </span>
      )}
      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pr-20 font-mono text-xs text-ink-mute">
        {delta ? (
          <b
            className={cn(
              "inline-flex items-center gap-0.5 font-medium",
              delta.positive ? "text-success" : "text-danger",
            )}
          >
            {delta.positive ? (
              <ArrowUpRight className="size-3" aria-hidden />
            ) : (
              <ArrowDownRight className="size-3" aria-hidden />
            )}
            {delta.positive ? "+" : ""}
            {delta.value}%
          </b>
        ) : null}
        <span className="truncate">{hint}</span>
      </span>
      {spark && spark.length > 0 && !loading ? (
        <Sparkline
          data={spark}
          tone={tone}
          variant="line"
          width={84}
          height={26}
          className="absolute right-5 bottom-4 opacity-90"
        />
      ) : null}
    </div>
  );
}
