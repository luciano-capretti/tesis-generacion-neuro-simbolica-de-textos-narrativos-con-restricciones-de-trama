import { useCallback } from "react";
import { useNavigate, type NavigateOptions } from "react-router-dom";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useTransitionNavigate
// ─────────────────────────────────────────────────────────────────────────────

type DocumentWithVT = Document & {
  startViewTransition?: (cb: () => void) => { finished: Promise<void> };
};

function supportsViewTransitions(): boolean {
  return typeof (document as DocumentWithVT).startViewTransition === "function";
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * Hook de navegación con crossfade suave via View Transitions API.
 * Cae al navigate normal si:
 *  - el browser no soporta la API (Firefox actual, Safari viejo),
 *  - el usuario pidió reduced motion,
 *  - se pasa `{ skipTransition: true }` en las options (ej. redirects
 *    programáticos donde el flash sería ruido).
 *
 * El crossfade está definido en `index.css` via `::view-transition-old(root)`
 * y `::view-transition-new(root)` — duración ~320ms.
 */
export function useTransitionNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (to: string | number, options?: NavigateOptions & { skipTransition?: boolean }) => {
      if (options?.skipTransition || !supportsViewTransitions() || prefersReducedMotion()) {
        if (typeof to === "number") navigate(to);
        else navigate(to, options);
        return;
      }
      (document as DocumentWithVT).startViewTransition!(() => {
        if (typeof to === "number") navigate(to);
        else navigate(to, options);
      });
    },
    [navigate],
  );
}
