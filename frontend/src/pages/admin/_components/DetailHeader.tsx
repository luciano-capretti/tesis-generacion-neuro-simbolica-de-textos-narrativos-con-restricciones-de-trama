import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN · DetailHeader
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Header editorial de las fichas de detalle del admin v2 (`.ficha-head` del
 * handoff): back link + título display (con `em` acento) + fila de meta mono +
 * slot opcional de métrica a la derecha, con la regla inferior fuerte (`ink`).
 */
export function DetailHeader({
  backTo,
  backLabel,
  title,
  meta,
  end,
  className,
}: {
  backTo: string;
  backLabel: string;
  /** Puede incluir `<em>` — se estiliza itálico + acento automáticamente. */
  title: ReactNode;
  /** Fila de meta (spans mono); se renderiza bajo el título. */
  meta?: ReactNode;
  /** Slot a la derecha (ej. promedio del juez en grande). */
  end?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-6", className)}>
      <Link
        to={backTo}
        className="inline-flex items-center gap-1.5 font-mono text-xs tracking-wider text-ink-mute uppercase hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        {backLabel}
      </Link>
      <header className="mt-3 grid grid-cols-[1fr_auto] items-end gap-5 border-b-2 border-ink pb-5">
        <div className="min-w-0">
          <h1
            className="font-display text-3xl leading-none font-normal text-ink [&_em]:text-accent-ink [&_em]:italic"
            style={{ letterSpacing: "-0.02em" }}
          >
            {title}
          </h1>
          {meta != null ? (
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs tracking-wider text-ink-mute uppercase [&_b]:font-medium [&_b]:text-ink">
              {meta}
            </div>
          ) : null}
        </div>
        {end != null ? <div className="shrink-0 text-right">{end}</div> : null}
      </header>
    </div>
  );
}
