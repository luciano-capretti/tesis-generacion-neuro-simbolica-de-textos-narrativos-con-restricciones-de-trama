import type { ReactNode } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · FormSection
// ─────────────────────────────────────────────────────────────────────────────

interface FormSectionProps {
  /** Número de sección, sin el `§` (lo agrega el componente). Ej: "01". */
  num: string;
  name: string;
  hint?: ReactNode;
  children: ReactNode;
}

/**
 * Fila de sección del form de pedido: columna izquierda con `§NN` Fraunces
 * italic + nombre + hint mono (sticky), derecha los campos. Migrado del BEM
 * `rsection*`. El `first-of-type` quita el borde superior de la primera sección
 * (siempre Config) — requiere que las secciones sean `<section>` hermanas.
 * Compartido por /requerimiento y /evaluadores.
 */
export function FormSection({ num, name, hint, children }: FormSectionProps) {
  return (
    <section className="grid grid-cols-1 gap-4 border-t border-line py-6 first-of-type:border-t-0 first-of-type:pt-3 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-8 sm:py-8 [&>:not(:first-child)]:min-w-0">
      <div className="font-mono text-xxs leading-relaxed tracking-caps text-ink-mute uppercase sm:sticky sm:top-6 sm:self-start">
        <span className="mb-2 block font-display text-2xl leading-none tracking-tight text-accent-ink normal-case italic">
          <span className="mr-1 text-accent">§</span>
          {num}
        </span>
        <span className="font-medium text-ink">{name}</span>
        {hint ? (
          <span className="mt-2 block font-mono text-xxs leading-relaxed tracking-widest normal-case">
            {hint}
          </span>
        ) : null}
      </div>
      <div>{children}</div>
    </section>
  );
}
