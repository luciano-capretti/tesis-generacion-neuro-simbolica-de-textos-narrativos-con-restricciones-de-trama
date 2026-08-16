import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN · Panel
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Contenedor editorial dominante del admin v2 (`.panel` del handoff): superficie
 * con borde, header opcional (eyebrow mono + título display con `em` acento +
 * meta a la derecha) y body. Reemplaza el uso ad-hoc de `Card` + `ChartCardHeader`
 * en las secciones del panel.
 *
 * El header sólo se renderiza si hay `eyebrow`, `title` o `headerEnd`. Para
 * tablas que van pegadas al borde (sin padding interno) usar `flushBody`.
 */
export function Panel({
  eyebrow,
  title,
  meta,
  headerEnd,
  children,
  className,
  bodyClassName,
  flushBody = false,
}: {
  eyebrow?: ReactNode;
  /** Puede incluir `<em>` — se estiliza itálico + acento automáticamente. */
  title?: ReactNode;
  meta?: ReactNode;
  /** Slot a la derecha del header (toggle, badge, etc.). */
  headerEnd?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  flushBody?: boolean;
}) {
  const hasHeader = eyebrow != null || title != null || headerEnd != null;
  return (
    <section
      className={cn("overflow-hidden rounded-md border border-line bg-surface", className)}
    >
      {hasHeader ? (
        <header className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            {eyebrow != null ? (
              <p className="mb-1 font-mono text-xs tracking-eyebrow text-ink-mute uppercase">
                {eyebrow}
              </p>
            ) : null}
            {title != null ? (
              <h2
                className="font-display text-xl font-normal text-ink [&_em]:text-accent-ink [&_em]:italic"
                style={{ letterSpacing: "-0.01em" }}
              >
                {title}
              </h2>
            ) : null}
          </div>
          {meta != null || headerEnd != null ? (
            <div className="flex shrink-0 items-baseline gap-4">
              {meta != null ? (
                <span className="font-mono text-xs tracking-wider text-ink-faint uppercase">
                  {meta}
                </span>
              ) : null}
              {headerEnd}
            </div>
          ) : null}
        </header>
      ) : null}
      <div className={cn(!flushBody && "p-5", bodyClassName)}>{children}</div>
    </section>
  );
}
