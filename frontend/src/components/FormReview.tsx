import type { ReactNode } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · FormReview
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Átomos del cuerpo del drawer de revisión del pedido (`OrderDrawerBody`),
 * compartidos por /requerimiento y /evaluadores. Cada page arma su resumen
 * (campos distintos) con estos dos bloques universales.
 */

/** Fila clave/valor: label mono a la izquierda, valor a la derecha. */
export function ReviewPair({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[80px_1fr] items-baseline gap-3 border-b border-line-soft py-2.5 text-sm">
      <span className="font-mono text-xxs tracking-caps text-ink-mute uppercase">{label}</span>
      <span className="min-w-0 font-medium break-words text-ink">{children}</span>
    </div>
  );
}

/** Sección con título mono + meta opcional a la derecha, separada por hairline. */
export function ReviewBlock({
  label,
  meta,
  children,
}: {
  label: string;
  meta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="mb-3 flex justify-between font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
        <span>{label}</span>
        {meta != null ? <span className="text-accent-ink">{meta}</span> : null}
      </p>
      {children}
    </div>
  );
}
