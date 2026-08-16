import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATOR · ScoreGauge
// ─────────────────────────────────────────────────────────────────────────────

export interface ScoreGaugeProps {
  /** Valor 1..max, o `null` si todavía no se puntuó. */
  value: number | null;
  max?: number;
  onChange: (v: number) => void;
  /** Etiqueta accesible del control. */
  label: string;
  disabled?: boolean;
  className?: string;
}

// Gauge de `max` segmentos (1..max) del evaluador público. Espeja `.gauge` del
// prototipo 16-EvaluadorPublico.html: los segmentos por debajo del valor quedan
// en ink, el valor actual en accent (pico) y el resto en line; sin puntuar, el
// primer segmento muestra un borde dashed accent como invitación.
//
// A11y: el contenedor es un `slider` enfocable (flechas/Home/End); los segmentos
// son decorativos pero clickeables con el mouse. Evita <button> nativos sueltos.
export function ScoreGauge({
  value,
  max = 10,
  onChange,
  label,
  disabled = false,
  className,
}: ScoreGaugeProps) {
  const has = value !== null;
  const current = value ?? 0;

  function set(n: number) {
    if (disabled) return;
    onChange(Math.min(max, Math.max(1, n)));
  }

  return (
    <div
      role="slider"
      aria-label={label}
      aria-valuemin={1}
      aria-valuemax={max}
      aria-valuenow={value ?? undefined}
      aria-valuetext={has ? `${value} / ${max}` : undefined}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          set(current + 1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          set(current - 1);
        } else if (e.key === "Home") {
          e.preventDefault();
          set(1);
        } else if (e.key === "End") {
          e.preventDefault();
          set(max);
        }
      }}
      className={cn(
        "flex gap-[3px] rounded-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      {Array.from({ length: max }, (_, i) => {
        const seg = i + 1;
        const filled = has && i < current - 1;
        const peak = has && i === current - 1;
        const hint = !has && i === 0;
        return (
          <span
            key={seg}
            aria-hidden
            onClick={() => set(seg)}
            className={cn(
              "h-3 flex-1 rounded-xs transition-colors",
              disabled ? "cursor-default" : "cursor-pointer",
              peak
                ? "bg-accent"
                : filled
                  ? "bg-ink"
                  : hint
                    ? "border-[1.5px] border-dashed border-accent bg-transparent"
                    : "bg-line",
              !filled && !peak && !hint && !disabled && "hover:bg-ink-mute",
            )}
          />
        );
      })}
    </div>
  );
}
