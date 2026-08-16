import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · ViewTransitionsLinks
// ─────────────────────────────────────────────────────────────────────────────

type DocumentWithVT = Document & {
  startViewTransition?: (cb: () => void) => { finished: Promise<void> };
};

/**
 * Monta un capture-phase listener global en el document para interceptar
 * clicks sobre `<a>` internos y envolver la navegación de React Router
 * en `document.startViewTransition` — el resultado es un crossfade suave
 * entre páginas sin tocar cada `<Link>` por separado.
 *
 * Deja pasar clicks con modificadores (⌘/ctrl/shift/alt + middle click)
 * para respetar "abrir en pestaña", "guardar enlace", etc. También ignora
 * targets externos, hash links, `download`, `target=_blank` y clicks ya
 * cancelados por otro handler.
 */
export function ViewTransitionsLinks() {
  const navigate = useNavigate();
  useEffect(() => {
    const vt = (document as DocumentWithVT).startViewTransition;
    if (!vt) return;
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    function onClick(e: MouseEvent) {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }
      const target = e.target as Element | null;
      const anchor = target?.closest?.("a") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "" && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      if (anchor.dataset.noVt === "true") return;
      const href = anchor.getAttribute("href");
      if (!href) return;
      // Solo rutas internas empezando en / (descartamos http/https/mailto/tel/#).
      if (!href.startsWith("/") || href.startsWith("//")) return;
      // Comparar contra el pathname actual para no re-navegar al mismo lugar.
      const nextUrl = new URL(anchor.href, window.location.origin);
      if (
        nextUrl.pathname === window.location.pathname &&
        nextUrl.search === window.location.search &&
        nextUrl.hash === window.location.hash
      ) {
        return;
      }

      e.preventDefault();
      (document as DocumentWithVT).startViewTransition!(() => {
        navigate(nextUrl.pathname + nextUrl.search + nextUrl.hash);
      });
    }

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [navigate]);
  return null;
}
