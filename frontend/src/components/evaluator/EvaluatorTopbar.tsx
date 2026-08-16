import { useTranslation } from "react-i18next";
import { AppMark } from "@/components";
import { Button } from "@/components/ui/button";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATOR · EvaluatorTopbar
// ─────────────────────────────────────────────────────────────────────────────

export interface EvaluatorTopbarProps {
  /** Índice 0-based del paso actual del flujo. */
  stepIndex: number;
  /** Cantidad total de pasos del flujo (para el % del thread). */
  totalSteps: number;
  /** Etiqueta del paso actual (ya traducida). */
  whereLabel: string;
  /** Muestra el botón "Saltar" (solo en la encuesta). */
  showSkip?: boolean;
  onSkip?: () => void;
}

// Chrome persistente del evaluador público: marca + etiqueta del paso + "thread"
// (barra de progreso accent visible en todas las fases del flujo). Espeja la
// `.topbar` + `.thread` del prototipo 16-EvaluadorPublico.html.
export function EvaluatorTopbar({
  stepIndex,
  totalSteps,
  whereLabel,
  showSkip = false,
  onSkip,
}: EvaluatorTopbarProps) {
  const { t } = useTranslation();
  const pct = Math.min(100, Math.max(0, ((stepIndex + 1) / totalSteps) * 100));

  return (
    <header className="relative z-[5] bg-bg">
      <div className="mx-auto flex max-w-360 items-center gap-3 px-4 py-3 text-ink sm:px-6 lg:px-10">
        <span className="flex items-center gap-2">
          <AppMark size={20} className="opacity-90" />
          <span className="font-display text-base leading-none font-normal tracking-tight italic">
            {t("evaluator.brand.taller")}{" "}
            <em className="text-accent-ink italic">{t("evaluator.brand.deCuentos")}</em>
          </span>
        </span>
        <span className="flex-1" />
        <span className="hidden font-mono text-xxs tracking-caps text-ink-faint uppercase sm:inline">
          {whereLabel}
        </span>
        {showSkip && onSkip ? (
          <Button
            type="button"
            variant="editorial-ghost"
            onClick={onSkip}
            className="h-auto px-3 py-2 text-xs"
          >
            {t("evaluator.topbar.skip")}
          </Button>
        ) : null}
      </div>
      <div className="h-[3px] bg-line-soft" aria-hidden>
        <div
          className="h-full bg-accent transition-[width] duration-500 ease-smooth motion-reduce:transition-none"
          style={{ width: `${pct}%` }}
        />
      </div>
    </header>
  );
}
