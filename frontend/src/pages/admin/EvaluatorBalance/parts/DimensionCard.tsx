import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Equal, Scale } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tag } from "@/components/primitives";
import { cn } from "@/lib/cn";

import { SEGMENT_CLASSES, StackedBar, type StackedSegment } from "./StackedBar";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATOR BALANCE · DimensionCard
// ─────────────────────────────────────────────────────────────────────────────

// Tolerancia de la suma (espeja la del BE: PUT exige sumar ~100 ±1).
const SUM_TOLERANCE = 1;

export interface DimensionCardProps {
  title: string;
  description: string;
  icon: ReactNode;
  options: string[];
  values: Record<string, number>;
  currentCounts: Record<string, number>;
  enabled: boolean;
  showStackedBar: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  onChange: (option: string, value: number) => void;
  onNormalize: () => void;
  onEqualize: () => void;
  labelFor?: (option: string) => string;
}

function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

export function DimensionCard({
  title,
  description,
  icon,
  options,
  values,
  currentCounts,
  enabled,
  showStackedBar,
  onToggleEnabled,
  onChange,
  onNormalize,
  onEqualize,
  labelFor,
}: DimensionCardProps) {
  const { t } = useTranslation();

  const totalCount = useMemo(
    () => options.reduce((acc, o) => acc + (currentCounts[o] ?? 0), 0),
    [options, currentCounts],
  );
  const sum = useMemo(
    () => options.reduce((acc, o) => acc + Math.round(values[o] ?? 0), 0),
    [options, values],
  );
  const sumValid = Math.abs(sum - 100) <= SUM_TOLERANCE;

  const segments: StackedSegment[] = useMemo(
    () =>
      options.map((o, i) => ({
        key: o,
        value: Math.round(values[o] ?? 0),
        className: SEGMENT_CLASSES[i % SEGMENT_CLASSES.length],
        label: labelFor ? labelFor(o) : o,
      })),
    [options, values, labelFor],
  );

  return (
    <div
      className={cn(
        "space-y-4 transition-colors",
        enabled ? "border-l-2 border-l-accent pl-4" : "pl-4 opacity-90",
      )}
    >
      <div className="flex flex-row items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "mt-0.5 flex size-8 items-center justify-center rounded-md [&_svg]:size-4",
              enabled ? "bg-accent-fog text-accent-ink" : "bg-muted text-muted-foreground",
            )}
            aria-hidden
          >
            {icon}
          </span>
          <div>
            <h2 className="font-display text-lg leading-tight text-ink">{title}</h2>
            <p className="mt-0.5 text-sm text-ink-mute">{description}</p>
          </div>
        </div>
        <Label className="flex shrink-0 items-center gap-2 text-xs text-ink-mute">
          {t("admin.balance.customize")}
          <Switch checked={enabled} onCheckedChange={onToggleEnabled} />
        </Label>
      </div>

      <div className="space-y-4">
        {showStackedBar && <StackedBar segments={segments} />}

        {enabled ? (
          <div className="flex items-center justify-between gap-3">
            <Tag tone={sumValid ? "success" : "danger"} shape="pill" className="font-mono">
              {t("admin.balance.sum", { n: sum })}
            </Tag>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onEqualize}
                className="gap-1.5"
              >
                <Equal aria-hidden />
                {t("admin.balance.equalize")}
              </Button>
              {!sumValid && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onNormalize}
                  title={t("admin.balance.normalizeHint")}
                  className="gap-1.5"
                >
                  <Scale aria-hidden />
                  {t("admin.balance.normalize")}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <Tag tone="neutral" shape="pill">
            {t("admin.balance.autoTag")}
          </Tag>
        )}

        <ul className="space-y-5">
          {options.map((option) => {
            const target = Math.round(values[option] ?? 0);
            const actual = pct(currentCounts[option] ?? 0, totalCount);
            return (
              <li key={option}>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <span className="truncate font-mono text-xs text-ink" title={option}>
                    {labelFor ? labelFor(option) : option}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 font-display text-lg italic",
                      enabled ? "text-ink" : "text-ink-mute",
                    )}
                  >
                    {target}%
                  </span>
                </div>
                {/* Track + fill + thumb (visual) con un range nativo transparente
                    encima para la interacción (teclado/drag, accesible). */}
                <div className={cn("relative h-2", !enabled && "opacity-60")}>
                  <div className="absolute inset-0 rounded-full bg-bg-sunk" />
                  <div
                    className="absolute top-0 bottom-0 left-0 rounded-full bg-accent"
                    style={{ width: `${target}%` }}
                  />
                  <span
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 size-4.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent shadow-sm"
                    style={{ left: `${target}%` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={target}
                    disabled={!enabled}
                    aria-label={t("admin.balance.targetFor", { option })}
                    onChange={(e) => onChange(option, Number(e.target.value))}
                    className="absolute inset-0 m-0 h-full w-full cursor-pointer appearance-none bg-transparent opacity-0 disabled:cursor-not-allowed"
                  />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-bg-sunk">
                    <div
                      className="h-full rounded-full bg-ink/45 transition-[width]"
                      style={{ width: `${actual}%` }}
                    />
                  </div>
                  <span className="shrink-0 font-mono text-xxs tracking-wide text-ink-soft uppercase tabular-nums">
                    {t("admin.balance.actual", { n: actual })}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
