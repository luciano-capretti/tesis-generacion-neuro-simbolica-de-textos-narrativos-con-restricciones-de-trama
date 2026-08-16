import * as React from "react";

import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// UI · Meter (componente editorial propio)
// ─────────────────────────────────────────────────────────────────────────────

type MeterSize = "sm" | "md";

// Altura por segmento según size; el pico (último lleno) va un poco más alto.
const SEG_H = { sm: "h-1.5", md: "h-2" } as const;
const SEG_PEAK = { sm: "h-2", md: "h-3" } as const;

// Meter editorial: fila de segmentos (10 para rúbrica, 5 para atributos).
// Vacío = línea · lleno = ink · pico (último lleno) = accent y un poco más alto.
// Sin puntuar (value 0) = primer segmento con borde punteado accent (invitación).
// Reemplaza al BEM `.gauge`.
export interface MeterProps extends Omit<React.ComponentProps<"div">, "onChange"> {
  value: number;
  /** Cantidad de segmentos. 10 para rúbrica, 5 para atributos. */
  max?: number;
  size?: MeterSize;
  interactive?: boolean;
  onValueChange?: (value: number) => void;
  /** aria-label descriptivo (requerido cuando es interactivo). */
  label?: string;
}

function Meter({
  value,
  max = 10,
  size = "md",
  interactive = false,
  onValueChange,
  label,
  className,
  ...props
}: MeterProps) {
  const clamped = Math.max(0, Math.min(value, max));
  const isEmpty = clamped <= 0;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive || !onValueChange) return;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowUp":
        e.preventDefault();
        onValueChange(Math.min(clamped + 1, max));
        break;
      case "ArrowLeft":
      case "ArrowDown":
        e.preventDefault();
        onValueChange(Math.max(clamped - 1, 0));
        break;
      case "Home":
        e.preventDefault();
        onValueChange(0);
        break;
      case "End":
        e.preventDefault();
        onValueChange(max);
        break;
    }
  };

  return (
    <div
      className={cn("flex items-end gap-0.5", className)}
      role={interactive ? "slider" : "meter"}
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={max}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={interactive ? handleKeyDown : undefined}
      {...props}
    >
      {Array.from({ length: max }, (_, i) => {
        const idx = i + 1;
        const filled = idx <= clamped;
        const peak = idx === clamped && clamped > 0;
        const emptyFirst = isEmpty && idx === 1;
        const bar = (
          <span
            className={cn(
              "block w-full rounded-xs transition-all",
              peak ? SEG_PEAK[size] : SEG_H[size],
              filled ? (peak ? "bg-accent" : "bg-ink") : "bg-line",
              emptyFirst && "border border-dashed border-accent bg-transparent",
            )}
          />
        );
        if (!interactive) {
          return <span key={idx} className="flex flex-1 items-end">{bar}</span>;
        }
        return (
          <button
            key={idx}
            type="button"
            tabIndex={-1}
            aria-label={`${idx} de ${max}`}
            // -my-2/py-2 extiende el área clickeable sin alterar el alto visual del segmento.
            onClick={() => onValueChange?.(idx === clamped ? idx - 1 : idx)}
            className="flex flex-1 -my-2 cursor-pointer items-end py-2"
          >
            {bar}
          </button>
        );
      })}
    </div>
  );
}

export { Meter };
