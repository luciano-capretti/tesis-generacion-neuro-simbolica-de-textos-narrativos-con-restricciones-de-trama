import { useEffect, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useReducedMotion
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Devuelve `true` si el usuario tiene `prefers-reduced-motion: reduce` activado.
 * Se suscribe a cambios de la media query para reflejar toggles en runtime.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return reduced;
}
