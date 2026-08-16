import { useSyncExternalStore } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// LAYOUT · useIsScrolled
// ─────────────────────────────────────────────────────────────────────────────

/** Suscribe al scroll con useSyncExternalStore para detectar si el
 *  viewport está en el tope. Evita re-renders innecesarios: sólo
 *  cambia cuando cruza el umbral de 4px. */
export function useIsScrolled(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("scroll", cb, { passive: true });
      return () => window.removeEventListener("scroll", cb);
    },
    () => window.scrollY > 4,
    () => false,
  );
}
