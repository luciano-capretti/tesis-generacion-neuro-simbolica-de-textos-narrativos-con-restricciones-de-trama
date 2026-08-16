import { useEffect, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useActiveSection
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tracker de sección activa basado en IntersectionObserver. Devuelve el id de
 * la sección actualmente más visible — útil para TOC sticky con highlight.
 * El `rootMargin` favorece la sección que entra desde abajo (offset top
 * 20%, bottom 70%) para que el highlight no salte temprano al hacer scroll.
 */
export function useActiveSection(toc: { id: string }[]): string {
  const firstId = toc[0]?.id ?? "";
  const [active, setActive] = useState(firstId);
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        // Si 2+ secciones intersectan a la vez (caso real con el rootMargin
        // negativo), el orden de `entries` lo decide el browser y no es
        // estable. Tomamos la sección con mayor intersectionRatio para que
        // el highlight del TOC sea determinístico. Mismo patrón que
        // EvaluatorApp usa para folio tracking.
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    toc.forEach((item) => {
      const el = document.getElementById(item.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [toc]);
  return active;
}
