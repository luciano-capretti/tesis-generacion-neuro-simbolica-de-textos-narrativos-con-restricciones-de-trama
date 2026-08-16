import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import { RUBRIC_KEYS, type RubricKey, type ScoreState } from "@/types/evaluator";
import { ScoreGauge } from "./ScoreGauge";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATOR · EvaluatorRubric
// ─────────────────────────────────────────────────────────────────────────────

export interface RubricSide {
  id: "a" | "b";
  /** Letra del chip (A / B). */
  letter: string;
  /** Nombre del cuento (Cuento A). */
  label: string;
  scores: ScoreState;
  onScore: (dim: RubricKey, val: number) => void;
}

export interface EvaluatorRubricProps {
  sides: [RubricSide, RubricSide];
  disabled?: boolean;
}

// Rúbrica del evaluador público (re-skin v2, 16-EvaluadorPublico.html): una
// tarjeta por criterio con los dos cuentos A/B lado a lado, cada uno con su
// ScoreGauge. Componente propio del flujo público.
export function EvaluatorRubric({ sides, disabled }: EvaluatorRubricProps) {
  return (
    <div className="grid gap-4">
      {RUBRIC_KEYS.map((rubric, index) => (
        <CritCard key={rubric} index={index + 1} rubric={rubric} sides={sides} disabled={disabled} />
      ))}
    </div>
  );
}

function CritCard({
  index,
  rubric,
  sides,
  disabled,
}: {
  index: number;
  rubric: RubricKey;
  sides: EvaluatorRubricProps["sides"];
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <article className="overflow-clip rounded-md border border-line bg-surface">
      <div className="px-6 pt-4 pb-3">
        <div className="flex items-baseline gap-4">
          <span className="font-mono text-xxs tracking-caps text-accent-ink">
            0{index}
          </span>
          <h4 className="m-0 font-display text-lg leading-none font-normal tracking-normal text-ink italic">
            {t(`evaluator.rubric.labels.${rubric}`)}
          </h4>
        </div>
        <p className="m-0 mt-2 max-w-[70ch] font-serif text-sm leading-snug text-ink-mute italic">
          {t(`evaluator.rubric.hints.${rubric}`)}
        </p>
      </div>
      <div className="grid grid-cols-1 border-t border-line-soft sm:grid-cols-2">
        {sides.map((side, i) => (
          <Lado
            key={side.id}
            side={side}
            rubric={rubric}
            divided={i === 1}
            disabled={disabled}
          />
        ))}
      </div>
    </article>
  );
}

function Lado({
  side,
  rubric,
  divided,
  disabled,
}: {
  side: RubricSide;
  rubric: RubricKey;
  divided: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const value = side.scores[rubric] ?? null;
  const scored = value !== null;
  return (
    <div
      className={cn(
        "px-6 pt-3 pb-4",
        divided && "border-t border-line-soft sm:border-t-0 sm:border-l",
      )}
    >
      <div className="mb-2 flex items-baseline gap-2">
        <span
          aria-hidden
          className={cn(
            "grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full font-display text-xs leading-none italic",
            scored
              ? "bg-accent text-bg"
              : "border border-line-strong bg-bg-sunk text-ink-mute",
          )}
        >
          {side.letter}
        </span>
        <span className="font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          {side.label}
        </span>
        <span
          className={cn(
            "ml-auto font-display text-2xl leading-none italic",
            scored ? "text-ink" : "text-ink-faint",
          )}
        >
          {scored ? value : "—"}
          <span className="ml-0.5 font-mono text-xxs tracking-wider text-ink-faint not-italic">
            /10
          </span>
        </span>
      </div>
      <ScoreGauge
        value={value}
        onChange={(v) => side.onScore(rubric, v)}
        label={`${side.label} · ${t(`evaluator.rubric.labels.${rubric}`)}`}
        disabled={disabled}
      />
      <p
        className={cn(
          "mt-[7px] font-mono text-xxs tracking-caps uppercase",
          scored ? "text-accent-ink" : "text-ink-faint",
        )}
      >
        {scored ? t("evaluator.rubric.scored") : t("evaluator.rubric.unrated")}
      </p>
    </div>
  );
}
