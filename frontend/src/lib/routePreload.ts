/**
 * Preload de chunks de rutas en hover/focus.
 *
 * Cada factory devuelve el `import()` correspondiente al mismo módulo que carga
 * el router en `App.tsx` (el literal difiere — `../pages/X` vs `./pages/X` —
 * pero resuelven al mismo módulo, y Vite deduplica por módulo → un único chunk).
 * Se invoca en `onMouseEnter` / `onFocus` de Links para adelantar la descarga.
 */

// ─────────────────────────────────────────────────────────────────────────────
// LIB · preload de rutas
// ─────────────────────────────────────────────────────────────────────────────

type Factory = () => Promise<unknown>;

const FACTORIES: Record<string, Factory> = {
  "/mis-generaciones": () => import("../pages/MisGeneraciones"),
  "/requerimiento": () => import("../pages/Requerimiento"),
  "/evaluadores": () => import("../pages/Evaluadores"),
  "/evaluacion": () => import("../pages/Evaluacion"),
  "/documentacion": () => import("../pages/Documentacion"),
};

const started = new Set<string>();

/** Kick off el import si aún no se inició. Safe de llamar muchas veces. */
export function preloadRoute(pathname: string): void {
  // Normaliza "/mis-generaciones/abc" -> "/mis-generaciones".
  const base = "/" + (pathname.split("/").filter(Boolean)[0] ?? "");
  const key = FACTORIES[base] ? base : pathname;
  if (started.has(key)) return;
  const factory = FACTORIES[key];
  if (!factory) return;
  started.add(key);
  // fire-and-forget; errores los maneja el router al navegar realmente.
  void factory().catch(() => {
    started.delete(key);
  });
}
