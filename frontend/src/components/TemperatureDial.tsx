import { useId } from "react";
import { cn } from "../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · TemperatureDial
// ─────────────────────────────────────────────────────────────────────────────

export interface TemperatureDialProps {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Rótulo del campo, encima del dial (p. ej. "Temperatura"). */
  label: string;
  /** Polo izquierdo / derecho (p. ej. "determinista" / "creativo"). */
  minLabel: string;
  maxLabel: string;
  /** Valor usado si el input emite algo no finito. */
  fallback?: number;
  className?: string;
}

/**
 * Dial de temperatura: `<input type=range>` con polos rotulados y valor en vivo.
 * Emite siempre un number finito (guard con `fallback`).
 */
export function TemperatureDial({
  value,
  onChange,
  min = 0,
  max = 2,
  step = 0.1,
  label,
  minLabel,
  maxLabel,
  fallback = 0.7,
  className,
}: TemperatureDialProps) {
  const id = useId();
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="flex items-baseline justify-between text-sm font-medium text-ink">
        {label}
        <span className="font-display text-base text-accent-ink italic" aria-hidden>
          {value.toFixed(1)}
        </span>
      </label>
      <div className="flex items-center gap-3">
        <span className="shrink-0 font-mono text-xxs tracking-widest text-ink-mute uppercase">
          {minLabel}
        </span>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={value.toFixed(1)}
          onChange={(e) => {
            const next = Number(e.target.value);
            onChange(Number.isFinite(next) ? next : fallback);
          }}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-line accent-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        />
        <span className="shrink-0 font-mono text-xxs tracking-widest text-ink-mute uppercase">
          {maxLabel}
        </span>
      </div>
    </div>
  );
}
