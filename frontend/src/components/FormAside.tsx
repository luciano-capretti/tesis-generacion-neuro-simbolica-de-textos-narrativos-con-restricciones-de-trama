import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import { Progress } from "./ui/progress";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · FormAside
// ─────────────────────────────────────────────────────────────────────────────

export interface FormStep {
  label: string;
  key: string;
}

type StepState = "done" | "current" | "todo";

interface FormAsideProps {
  steps: FormStep[];
  currentKey: string;
  orderNum?: string;
  completionPct?: number;
  allSectionsComplete?: boolean;
}

function inferState(idx: number, currentIdx: number): StepState {
  if (idx < currentIdx) return "done";
  if (idx === currentIdx) return "current";
  return "todo";
}

// Anillo accent = sección actual (reusado en los dots y en la leyenda).
const RING_ACTUAL = "border-accent shadow-[inset_0_0_0_3px_var(--color-accent)]";

// Estado unificado del rediseño: anillo accent = actual, relleno ink + ✓ =
// completa, borde line-strong = pendiente (mismo lenguaje que la leyenda).
const DOT_CLASS: Record<StepState, string> = {
  done: "border-ink bg-ink after:absolute after:inset-0 after:grid after:place-items-center after:text-[9px] after:text-bg after:content-['✓']",
  current: RING_ACTUAL,
  todo: "border-line-strong",
};

export function FormAside({
  steps,
  currentKey,
  orderNum = "0148",
  completionPct,
  allSectionsComplete = false,
}: FormAsideProps) {
  const { t } = useTranslation();
  const currentIdx = steps.findIndex((s) => s.key === currentKey);
  const safeCurrentIdx = currentIdx < 0 ? 0 : currentIdx;
  const pct = allSectionsComplete
    ? 100
    : (completionPct ?? Math.round((safeCurrentIdx / Math.max(steps.length, 1)) * 100));

  return (
    <div className="flex min-h-0 flex-col border-r border-ink bg-bg-sunk max-lg:hidden">
      <aside className="sticky top-5 min-h-0 w-full flex-auto self-stretch overflow-x-hidden overflow-y-auto p-[clamp(16px,4vw,32px)] [max-height:calc(100dvh-2.5rem)]">
        <div className="mb-6 border-b border-line pb-5 font-mono text-xxs tracking-caps text-ink-mute uppercase">
          <span>{t("formAside.orderInProgress")}</span>
          <span className="mt-1 block font-display text-3xl leading-tight tracking-tight text-ink normal-case italic">
            <span className="text-accent-ink">№ </span>
            {orderNum}
          </span>
        </div>

        <p className="mb-4 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          {t("formAside.sections")}
        </p>
        <ol className="mb-6 list-none p-0">
          {steps.map((s, i) => {
            const state = allSectionsComplete ? "done" : inferState(i, safeCurrentIdx);
            return (
              <li
                key={s.key}
                data-state={state}
                className={cn(
                  "grid grid-cols-[18px_1fr] items-center gap-3 border-b border-line-soft py-2.5 text-sm",
                  state === "current" ? "font-medium text-ink" : "text-ink-soft",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "relative size-3 rounded-full border-[1.5px]",
                    DOT_CLASS[state],
                  )}
                />
                <span>{s.label}</span>
              </li>
            );
          })}
        </ol>

        <div className="mt-6 border-t border-line pt-5">
          <p className="mb-1.5 flex justify-between font-mono text-xxs tracking-widest text-ink-mute uppercase">
            <span>{t("formAside.completion")}</span>
            <strong className="text-ink">{pct}%</strong>
          </p>
          {/* Radix Progress: track line + relleno accent (mismo lenguaje que
              los dots de los steps). El selector [&>*] colorea el Indicator. */}
          <Progress
            value={pct}
            aria-label={t("formAside.completion")}
            className="h-1.5 rounded-full bg-line [&>*]:rounded-full [&>*]:bg-accent"
          />
        </div>

        <div className="mt-6 grid gap-2 border-t border-line pt-5 font-mono text-xxs tracking-wider text-ink-mute uppercase">
          <div className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-full bg-ink" />
            {t("formAside.legend.complete")}
          </div>
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className={cn("size-3 rounded-full border-[1.5px]", RING_ACTUAL)}
            />
            {t("formAside.legend.current")}
          </div>
          <div className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-full border-[1.5px] border-line-strong" />
            {t("formAside.legend.pending")}
          </div>
        </div>
      </aside>
    </div>
  );
}
