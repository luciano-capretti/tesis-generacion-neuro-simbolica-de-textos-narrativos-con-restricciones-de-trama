import { cn } from "../../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// LIBRARY · ShelfSkeleton
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Placeholder para la estantería mientras carga: fila de lomos en gris
 * con alturas variadas + baseline. Sin interactividad; respeta la misma
 * geometría (42px de ancho, alturas ~220-320px) que los lomos reales.
 */
export function ShelfSkeleton({ count = 12 }: { count?: number }) {
  // Alturas pseudo-random estables (sin depender de data) — basta con una
  // secuencia fija que se repita: el usuario ve el mismo perfil cada load.
  const heights = [260, 220, 290, 240, 270, 225, 255, 285, 230, 275, 245, 310];
  return (
    <div className="relative" aria-busy="true" aria-label="Cargando biblioteca">
      <div className="px-12">
        <div className="flex min-h-85 items-end gap-1.5">
          {Array.from({ length: count }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "shrink-0 animate-pulse rounded-t-xs",
                "bg-bg-sunk",
                "shadow-[inset_2px_0_0_oklch(1_0_0_/_0.08),inset_-2px_0_0_oklch(0_0_0_/_0.10)]",
              )}
              style={{
                width: "42px",
                height: `${heights[i % heights.length]}px`,
                animationDelay: `${(i % 6) * 80}ms`,
              }}
            />
          ))}
        </div>
      </div>
      <div
        aria-hidden
        className="mx-12 h-2 rounded-xs shadow-shelf"
        style={{
          background:
            "linear-gradient(180deg, oklch(from var(--ink) calc(l + 0.08) c h) 0%, var(--ink) 100%)",
        }}
      />
    </div>
  );
}
