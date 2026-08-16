import { useEffect, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · ReadingProgress
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Barra de progreso de lectura: fija arriba, su ancho crece de 0 a 100%
 * según cuánto se scrolleó la página. Decorativa (`aria-hidden`).
 *
 * Queda en `z-[60]`, por debajo del `TopProgressBar` de navegación
 * (`z-[9999]`, transitorio), así no compiten cuando una ruta está cargando.
 *
 * `value` permite forzar el ancho (stories/tests) sin depender del scroll real.
 */
export function ReadingProgress({ value }: { value?: number }) {
  const [progress, setProgress] = useState(value ?? 0);

  useEffect(() => {
    if (value != null) return;
    function onScroll() {
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      setProgress(max > 0 ? (el.scrollTop / max) * 100 : 0);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [value]);

  const width = value ?? progress;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]">
      <div
        className="h-full bg-accent transition-[width] duration-100 ease-linear motion-reduce:transition-none"
        style={{ width: `${Math.max(0, Math.min(100, width))}%` }}
      />
    </div>
  );
}
