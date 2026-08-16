import { useEffect, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useMediaQuery
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Suscripción a una media query CSS. Devuelve `true` cuando matchea.
 * SSR-safe: en server devuelve `false`.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia(query);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    setMatches(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

/** Mobile = abajo del breakpoint `lg` de Tailwind (1024px). */
export function useIsMobile(): boolean {
  return useMediaQuery("(max-width: 1023px)");
}
