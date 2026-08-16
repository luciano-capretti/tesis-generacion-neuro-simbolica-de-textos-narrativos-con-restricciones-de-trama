import { useTranslation } from "react-i18next";
import { useSimulatedProgress } from "@/hooks/useSimulatedProgress";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATOR · EvaluatorGenerating
// ─────────────────────────────────────────────────────────────────────────────

export interface EvaluatorGeneratingProps {
  /**
   * Override del porcentaje (solo para stories/tests). En runtime se omite y se
   * usa el progreso simulado de `useSimulatedProgress`.
   */
  percent?: number;
}

// Fases del proto (16-EvaluadorPublico.html): umbrales de "arranca" (run) y
// "completa" (done) derivados del porcentaje, espejando el script del prototipo.
const FASES = ["consigna", "cuentoA", "cuentoB", "lectura"] as const;
const RUN_AT = [0, 10, 50, 90];
const DONE_AT = [0, 48, 88, 98];

type FaseStatus = "done" | "run" | "todo";
function faseStatus(p: number, i: number): FaseStatus {
  if (p > DONE_AT[i]) return "done";
  if (p >= RUN_AT[i]) return "run";
  return "todo";
}

// Pantalla dedicada de generación: dos lomos llenándose + checklist de fases +
// barra de progreso. Se muestra mientras `phase === "generating"`.
export function EvaluatorGenerating({ percent }: EvaluatorGeneratingProps) {
  const { t } = useTranslation();
  const live = useSimulatedProgress(percent === undefined, "full");
  const p = percent ?? live;

  const bookA = Math.min(100, p * 2);
  const bookB = Math.max(0, (p - 50) * 2);
  const pct = Math.floor(p);

  return (
    <main className="grid min-h-140 place-items-center px-6 py-12 sm:px-8">
      <div className="w-full max-w-130 text-center">
        <p className="m-0 inline-flex items-center gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          <span aria-hidden className="inline-block h-px w-6 bg-accent" />
          {t("evaluator.generating.eyebrow")}
          <span aria-hidden className="inline-block h-px w-6 bg-accent" />
        </p>
        <h2 className="m-0 mt-5 font-display text-[clamp(30px,4vw,42px)] leading-none font-normal tracking-tight text-ink italic">
          {t("evaluator.generating.title")}
        </h2>
        <p className="m-0 mt-2 mb-8 font-serif text-base text-ink-soft">
          {t("evaluator.generating.sub")}
        </p>

        {/* dos lomos llenándose */}
        <div aria-hidden className="mb-8 flex justify-center gap-5">
          {(
            [
              { h: bookA, label: t("evaluator.generating.bookA") },
              { h: bookB, label: t("evaluator.generating.bookB") },
            ] as const
          ).map((b, i) => (
            <div key={i} className="w-16">
              <div className="relative h-30 overflow-hidden rounded-[4px_8px_8px_4px] border border-line-strong bg-bg-sunk">
                <span
                  aria-hidden
                  className="absolute top-0 bottom-0 left-[9px] w-px bg-black/18"
                />
                <span
                  className="absolute inset-x-0 bottom-0 bg-[linear-gradient(170deg,oklch(0.52_0.12_42),oklch(0.43_0.11_38))] transition-[height] duration-300 ease-out motion-reduce:transition-none"
                  style={{ height: `${b.h}%` }}
                />
              </div>
              <span className="mt-2 block font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
                {b.label}
              </span>
            </div>
          ))}
        </div>

        {/* checklist de fases */}
        <ul className="mx-auto mb-8 grid max-w-82.5 list-none gap-2 p-0 text-left">
          {FASES.map((f, i) => {
            const st = faseStatus(p, i);
            return (
              <li
                key={f}
                className={
                  "flex items-center gap-2.5 font-mono text-xxs tracking-widest uppercase " +
                  (st === "done"
                    ? "text-ink-soft"
                    : st === "run"
                      ? "text-accent-ink"
                      : "text-ink-faint")
                }
              >
                <span
                  aria-hidden
                  className={
                    "grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border text-xs font-semibold " +
                    (st === "done"
                      ? "border-success bg-success/15 text-success"
                      : st === "run"
                        ? "border-accent"
                        : "border-line-strong")
                  }
                >
                  {st === "done" ? (
                    "✓"
                  ) : st === "run" ? (
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none" />
                  ) : null}
                </span>
                {t(`evaluator.generating.fases.${f}`)}
              </li>
            );
          })}
        </ul>

        {/* barra + % */}
        <div className="mx-auto h-1 max-w-82.5 overflow-hidden rounded-full bg-line-soft">
          <span
            className="block h-full bg-accent transition-[width] duration-300 ease-linear motion-reduce:transition-none"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="mt-2 block font-mono text-xxs tracking-widest text-ink-mute tabular-nums">
          {t("evaluator.generating.percent", { n: pct })}
        </span>
      </div>
    </main>
  );
}
