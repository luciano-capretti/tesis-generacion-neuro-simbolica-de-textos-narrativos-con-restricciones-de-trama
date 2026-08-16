import type { ReactNode } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · FormHead
// ─────────────────────────────────────────────────────────────────────────────

interface FormHeadStamp {
  /** Texto del sello (ej: "Pedido"). */
  label: string;
  /** Número del pedido del usuario (ej: "REQ-001"). */
  orderNum: string;
  /** Número total acumulado (ej: "REQTOT-0001"). */
  totalNum: string;
  /** Fecha ya formateada. */
  date: string;
}

interface FormHeadProps {
  eyebrow: string;
  /** Título; el caller pasa el nodo (típicamente un `<Trans>` con `<em>`). */
  title: ReactNode;
  sub: string;
  stamp: FormHeadStamp;
}

/**
 * Cabecera editorial del form de pedido, compartida por /requerimiento y
 * /evaluadores. Migrada del BEM `req-head*`: eyebrow mono con hairline accent,
 * título Fraunces (con `em` en accent-ink), subtítulo serif y sello mono a la
 * derecha. La barra accent inferior va como `after:`.
 */
export function FormHead({ eyebrow, title, sub, stamp }: FormHeadProps) {
  return (
    <header className="relative mt-4 grid grid-cols-[1fr_auto] items-end gap-6 border-b-2 border-ink pb-6 after:absolute after:-bottom-1.5 after:left-0 after:h-0.5 after:w-20 after:bg-accent after:content-['']">
      <div>
        <p className="mb-4 flex items-center gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase before:h-px before:w-7 before:bg-accent before:content-['']">
          {eyebrow}
        </p>
        <h2 className="mb-3 max-w-[18ch] font-display text-[clamp(32px,4vw,52px)] leading-none font-normal tracking-tight text-ink [&_em]:text-accent-ink [&_em]:italic">
          {title}
        </h2>
        <p className="m-0 max-w-[50ch] font-serif text-base leading-normal text-ink-soft">{sub}</p>
      </div>
      <div className="text-right font-mono text-xxs leading-relaxed tracking-caps text-ink-mute uppercase">
        {stamp.label}
        <strong className="block font-display text-xl leading-tight font-medium tracking-tight text-ink normal-case italic">
          {stamp.orderNum}
        </strong>
        <span className="block">{stamp.totalNum}</span>
        <span className="block">{stamp.date}</span>
      </div>
    </header>
  );
}
