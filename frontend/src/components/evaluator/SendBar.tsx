import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATOR · SendBar
// ─────────────────────────────────────────────────────────────────────────────

export interface SendBarProps {
  /** Puntuaciones completadas (0..total). */
  done: number;
  /** Total de puntuaciones requeridas (10 = 5 criterios × 2 cuentos). */
  total: number;
  canSubmit: boolean;
  submitting?: boolean;
  onSubmit: () => void;
}

const RING_R = 20;
const RING_C = 2 * Math.PI * RING_R;

// Barra sticky de envío del evaluador público (16-EvaluadorPublico.html): anillo
// SVG con el conteo de puntuaciones, estado en texto y CTA de envío.
export function SendBar({ done, total, canSubmit, submitting = false, onSubmit }: SendBarProps) {
  const { t } = useTranslation();
  const ready = done >= total;
  const missing = Math.max(0, total - done);
  const offset = RING_C * (1 - done / total);

  return (
    <div className="sticky bottom-4 z-20 mt-8 flex flex-wrap items-center gap-4 rounded-md border border-line bg-surface-raised px-6 py-4 shadow-lg sm:flex-nowrap sm:gap-5">
      <div className="relative h-11.5 w-11.5 shrink-0" aria-hidden>
        <svg viewBox="0 0 46 46" className="h-11.5 w-11.5 -rotate-90" fill="none">
          <circle cx="23" cy="23" r={RING_R} strokeWidth="3" className="stroke-line" />
          <circle
            cx="23"
            cy="23"
            r={RING_R}
            strokeWidth="3"
            strokeLinecap="round"
            className="stroke-accent transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none"
            strokeDasharray={RING_C}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center font-display text-base leading-none text-ink italic">
          {ready ? "✓" : done}
        </span>
      </div>
      <div className="min-w-0">
        <b className="block font-display text-lg leading-none font-normal tracking-normal text-ink italic">
          {ready ? t("evaluator.rubric.ready") : t("evaluator.rubric.missing", { n: missing })}
        </b>
        <span className="mt-1 block font-mono text-xxs tracking-caps text-ink-mute uppercase">
          {ready ? t("evaluator.sendbar.readySub") : t("evaluator.sendbar.sub")}
        </span>
      </div>
      <Button
        type="button"
        variant="accent"
        onClick={onSubmit}
        disabled={!canSubmit}
        className="ml-auto h-auto w-full px-6 py-3 text-xs sm:w-auto"
      >
        {submitting ? t("evaluator.rubric.submitting") : t("evaluator.rubric.submit")}
      </Button>
    </div>
  );
}
