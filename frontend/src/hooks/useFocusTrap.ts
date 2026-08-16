import { useEffect, type RefObject } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useFocusTrap
// ─────────────────────────────────────────────────────────────────────────────

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
  "[contenteditable='true']",
].join(",");

function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute("aria-hidden") && el.offsetParent !== null,
  );
}

/**
 * Mantiene el foco dentro de `containerRef` mientras `enabled` sea `true`.
 *
 * - Al activarse: mueve el foco al primer focusable dentro del contenedor
 *   (o al nodo marcado con `data-autofocus` si existe).
 * - Redirige Tab / Shift-Tab para hacer ciclo dentro del contenedor.
 * - Al desactivarse: devuelve el foco al elemento que estaba activo antes.
 *
 * El listener se agrega en capture phase para interceptar antes de que otros
 * handlers puedan cambiar el foco.
 */
export function useFocusTrap(enabled: boolean, containerRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;
    if (!container) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;

    // Foco inicial: [data-autofocus] > primer focusable > contenedor.
    const autofocus = container.querySelector<HTMLElement>("[data-autofocus]");
    const initial = autofocus ?? getFocusable(container)[0] ?? container;
    initial.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = getFocusable(container);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (active === first || !container.contains(active)) {
          e.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else {
        if (active === last || !container.contains(active)) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      // Intentar devolver el foco al disparador anterior.
      if (previouslyFocused && document.contains(previouslyFocused)) {
        try {
          previouslyFocused.focus({ preventScroll: true });
        } catch {
          /* noop */
        }
      }
    };
  }, [enabled, containerRef]);
}
