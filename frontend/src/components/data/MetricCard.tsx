import type { HTMLAttributes, ReactNode, Ref } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// DATA · MetricCard
// ─────────────────────────────────────────────────────────────────────────────

export type MetricTrendDirection = "up" | "down" | "flat";

export interface MetricTrend {
  direction: MetricTrendDirection;
  text: string;
}

export interface MetricCardProps extends HTMLAttributes<HTMLDivElement> {
  label: ReactNode;
  value: ReactNode;
  trend?: MetricTrend;
  icon?: ReactNode;
  isLoading?: boolean;
  ref?: Ref<HTMLDivElement>;
}

const TREND_TONE: Record<MetricTrendDirection, string> = {
  up: "text-success",
  down: "text-danger",
  flat: "text-ink-mute",
};

const TREND_SYMBOL: Record<MetricTrendDirection, string> = {
  up: "▲",
  down: "▼",
  flat: "·",
};

export function MetricCard({
  label,
  value,
  trend,
  icon,
  isLoading,
  className,
  ref,
  ...props
}: MetricCardProps) {
  return (
    <Card
      ref={ref}
      className={cn("rounded-md border-line bg-surface shadow-none", className)}
      {...props}
    >
      <CardContent className="flex flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-ink-mute">
            {label}
          </span>
          {icon ? (
            <span aria-hidden className="text-ink-soft">
              {icon}
            </span>
          ) : null}
        </div>
        {isLoading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <span className="font-serif text-2xl leading-tight text-ink">{value}</span>
        )}
        {trend ? (
          <span className={cn("text-xs", TREND_TONE[trend.direction])}>
            <span aria-hidden className="mr-1">
              {TREND_SYMBOL[trend.direction]}
            </span>
            {trend.text}
          </span>
        ) : null}
      </CardContent>
    </Card>
  );
}
