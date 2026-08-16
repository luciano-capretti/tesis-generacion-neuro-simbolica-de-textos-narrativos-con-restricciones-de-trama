/**
 * Iconos SVG reutilizables para `<EmptyState.Icon>`. Se exportan como JSX
 * estáticos (no componentes) para evitar re-instanciar en cada render.
 *
 * Si crece la familia, considerar lucide-react que ya está como dep.
 */

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · EmptyState icons
// ─────────────────────────────────────────────────────────────────────────────

export const EmptyIconBook = (
  <svg
    width="28"
    height="28"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 4h9a3 3 0 0 1 3 3v13" />
    <path d="M4 4v15a1 1 0 0 0 1 1h11" />
    <path d="M16 7h4v13H8" />
  </svg>
);

export const EmptyIconQuill = (
  <svg
    width="28"
    height="28"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M5 19c6-1 11-6 14-14-6 1-11 6-14 14z" />
    <path d="M5 19l3-3" />
    <path d="M3 21h8" />
  </svg>
);

export const StateIconError = (
  <svg
    width="28"
    height="28"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M10.3 3.3 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.3a2 2 0 0 0-3.4 0z" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </svg>
);

export const EmptyIconList = (
  <svg
    width="28"
    height="28"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M8 6h12" />
    <path d="M8 12h12" />
    <path d="M8 18h12" />
    <circle cx="4" cy="6" r="1" />
    <circle cx="4" cy="12" r="1" />
    <circle cx="4" cy="18" r="1" />
  </svg>
);
