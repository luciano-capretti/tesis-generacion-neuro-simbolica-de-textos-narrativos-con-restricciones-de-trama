import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATOR BALANCE · StackedBar
// ─────────────────────────────────────────────────────────────────────────────

export interface StackedSegment {
  key: string;
  value: number;
  className: string;
  label: string;
}

// Paleta de 12 tonos para cubrir los 12 presets sin repetir: los 3 hues del
// sistema (accent cálido / accent-cool teal / ink neutro) en 4 escalas de
// opacidad cada uno, intercalados por hue para que dos segmentos consecutivos
// nunca compartan tono. Las dimensiones chicas (pair_type=3, modelo=2) usan los
// primeros. Sin colores nuevos fuera del design system: solo opacidad.
export const SEGMENT_CLASSES = [
  "bg-accent",
  "bg-accent-cool",
  "bg-ink/65",
  "bg-accent/75",
  "bg-accent-cool/75",
  "bg-ink/45",
  "bg-accent/50",
  "bg-accent-cool/50",
  "bg-ink/30",
  "bg-accent/30",
  "bg-accent-cool/30",
  "bg-ink/18",
] as const;

/** Barra apilada que muestra una distribución como segmentos proporcionales. */
export function StackedBar({ segments }: { segments: StackedSegment[] }) {
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0) || 1;
  return (
    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
      {segments.map((s) =>
        s.value > 0 ? (
          <div
            key={s.key}
            className={cn("h-full", s.className)}
            style={{ width: `${(Math.max(0, s.value) / total) * 100}%` }}
            title={`${s.label}: ${Math.round(s.value)}%`}
          />
        ) : null,
      )}
    </div>
  );
}
