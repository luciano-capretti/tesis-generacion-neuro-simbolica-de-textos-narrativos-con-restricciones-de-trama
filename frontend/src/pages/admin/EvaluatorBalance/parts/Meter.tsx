import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATOR BALANCE · Meter
// ─────────────────────────────────────────────────────────────────────────────

export interface MeterProps {
  /** Valor 0-100. Se clampea. */
  value: number;
  /** Clase del relleno (color). Default: accent. */
  barClassName?: string;
  className?: string;
}

/** Barra horizontal de un solo valor (0-100). El ancho es data-driven (única
 *  excepción a "cero style inline": el color vive en clases). */
export function Meter({ value, barClassName, className }: MeterProps) {
  const w = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn("h-full rounded-full bg-accent transition-[width]", barClassName)}
        style={{ width: `${w}%` }}
      />
    </div>
  );
}
