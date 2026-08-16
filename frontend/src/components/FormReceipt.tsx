// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · FormReceipt
// ─────────────────────────────────────────────────────────────────────────────

interface FormReceiptProps {
  /** Sello del pedido (ej: "REQ-001" / "EV-001"). */
  orderNum: string;
  /** Línea de resumen (ej: "82% completo"). */
  summaryLabel: string;
  /** Texto del pill de acción (ej: "Ver"). */
  viewLabel: string;
  /** Refleja si el drawer asociado está abierto (`aria-expanded`). */
  expanded: boolean;
  onClick: () => void;
}

/**
 * Recibo compacto sticky (abajo-derecha; full-width abajo en mobile) que abre
 * el drawer de revisión del pedido. Compartido por /requerimiento y
 * /evaluadores. El click valida y abre el `FormDrawer`.
 */
export function FormReceipt({ orderNum, summaryLabel, viewLabel, expanded, onClick }: FormReceiptProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      className="fixed right-6 bottom-6 z-30 grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-md border border-line-strong bg-surface-raised px-4 py-3 text-left shadow-lg transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-lg:inset-x-4 max-lg:bottom-4"
    >
      <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" aria-hidden>
        <rect
          x="5"
          y="3"
          width="14"
          height="18"
          rx="1.5"
          className="fill-surface stroke-ink"
          strokeWidth="1.6"
        />
        <path
          d="M8 8h8M8 12h8M8 16h5"
          className="stroke-ink-mute"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <span className="min-w-0">
        <strong className="block font-mono text-xs tracking-wider text-ink">{orderNum}</strong>
        <span className="font-mono text-xxs tracking-widest text-ink-mute uppercase">
          {summaryLabel}
        </span>
      </span>
      <span className="rounded-full border border-accent px-2.5 py-1 font-mono text-xxs tracking-widest text-accent-ink uppercase">
        {viewLabel}
      </span>
    </button>
  );
}
