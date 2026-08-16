import type { ReactNode } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · FormShell
// ─────────────────────────────────────────────────────────────────────────────

interface FormShellProps {
  /** Riel lateral con los pasos (típicamente `<FormAside />`). Se oculta solo
   *  en mobile (el propio FormAside trae `max-lg:hidden`). */
  aside: ReactNode;
  children: ReactNode;
}

/**
 * Layout del form de pedido compartido por /requerimiento y /evaluadores:
 * grid `[aside | main]` bordeado arriba/abajo. Migrado del BEM `req-layout` +
 * `req-main`. En mobile colapsa a una columna (el aside se oculta).
 */
export function FormShell({ aside, children }: FormShellProps) {
  return (
    <div className="grid grid-cols-1 items-stretch border-y border-ink lg:grid-cols-[240px_minmax(0,1fr)]">
      {aside}
      <div className="min-w-0 p-[clamp(16px,4vw,32px)]">{children}</div>
    </div>
  );
}
