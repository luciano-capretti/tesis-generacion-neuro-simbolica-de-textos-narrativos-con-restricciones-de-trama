import { forwardRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn";
import { AppQuill } from "./AppQuill";
import { HardcoverFrame } from "./HardcoverFrame";
import type { BookMetadata } from "./StoryBook";

// ─────────────────────────────────────────────────────────────────────────────
// STORY-BOOK · BookBackCover
// ─────────────────────────────────────────────────────────────────────────────

export type BackCoverEvaluation = {
  criteria: { key: string; label: string; score: number }[];
  max: number;
  /** Promedio humano 0..max. */
  avg: number;
  /** Promedio LLM juez opcional (si existe). */
  judgeAvg?: number;
  evaluatedAt?: string | null;
  evaluator?: string;
};

type BackCoverProps = {
  totalPages: number;
  wordCount: number;
  metadata?: BookMetadata;
  evaluation?: BackCoverEvaluation;
};

export const BookBackCover = forwardRef<HTMLDivElement, BackCoverProps>(function BookBackCover(
  { totalPages, wordCount, metadata, evaluation },
  ref,
) {
  const { t, i18n } = useTranslation();
  const { modeLabel, modelHint, serial } = metadata ?? {};
  return (
    <HardcoverFrame
      ref={ref}
      spineSide="right"
      top={
        <>
          <div
            className={cn(
              "grid size-7.5 place-items-center rounded-full",
              "border border-white/45",
              "bg-black/14 text-book-paper",
              "shadow-[inset_0_1px_0_oklch(1_0_0_/_0.15)]",
            )}
            aria-hidden
          >
            <AppQuill size={16} />
          </div>
          <p className="m-0 text-center font-mono text-xxs tracking-book text-white/82 uppercase">
            {t("book.backCover.colophon")}
          </p>
        </>
      }
      middle={
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          {evaluation ? (
            <div className="flex flex-col gap-2.5 py-2">
              <p className="m-0 text-center font-mono text-xxs tracking-eyebrow text-white/62 uppercase">
                {t("book.backCover.rubric")}
                {evaluation.evaluator ? ` · ${evaluation.evaluator}` : ""}
              </p>
              <ul className="m-0 grid list-none gap-2 p-0">
                {evaluation.criteria.map((c) => (
                  <li
                    key={c.key}
                    className="flex items-baseline justify-between gap-3 border-b border-white/14 pb-1.5"
                  >
                    <span className="truncate font-display text-sm italic text-white/88">
                      {c.label}
                    </span>
                    <b className="shrink-0 font-mono text-xs font-medium tracking-wider text-white/96 tabular-nums">
                      {c.score}
                      <span className="text-white/55"> /{evaluation.max}</span>
                    </b>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center py-4">
              <p className="m-0 text-center font-serif text-sm text-white/70 italic">
                {t("book.backCover.notEvaluated")}
              </p>
            </div>
          )}

          {evaluation ? (
            <div
              className={cn(
                "grid min-h-0 flex-1 items-center justify-items-center py-2",
                evaluation.judgeAvg != null ? "grid-cols-2 gap-3" : "grid-cols-1",
              )}
            >
              <StampScore
                label={t("book.backCover.reader")}
                value={evaluation.avg}
                max={evaluation.max}
              />
              {evaluation.judgeAvg != null ? (
                <StampScore
                  label={t("book.backCover.judge")}
                  value={evaluation.judgeAvg}
                  max={evaluation.max}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      }
      bottom={
        // Dos filas: a 12px (piso a11y) todo junto no entra en tapas angostas.
        <>
          <div
            className={cn(
              "flex w-full items-baseline justify-between gap-3",
              "font-mono text-xxs tracking-caps text-white/62 uppercase",
            )}
          >
            <span>
              {t("book.backCover.stats", {
                pages: totalPages,
                words: wordCount.toLocaleString(i18n.language),
              })}
            </span>
            {serial ? (
              <em className="truncate font-display text-sm tracking-normal normal-case italic text-book-paper">
                № {serial}
              </em>
            ) : null}
          </div>
          <div
            className={cn(
              "flex w-full items-baseline justify-between gap-3",
              "font-mono text-xxs tracking-caps text-white/55 uppercase",
            )}
          >
            {modeLabel ? <span>{modeLabel}</span> : <span />}
            {modelHint ? <span className="truncate">{modelHint}</span> : <span />}
          </div>
        </>
      }
    />
  );
});

/** Sello circular fino del colofón (cf. `.backc__seal` del prototipo). */
function StampScore({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div
      className={cn(
        "grid size-19.5 place-content-center justify-items-center gap-0.5",
        "rounded-full border-[1.5px] border-book-foil/60",
      )}
    >
      <span className="font-mono text-xxs tracking-eyebrow text-white/75 uppercase">
        {label}
      </span>
      <b className="font-display text-2xl leading-none font-normal tracking-tight text-book-paper">
        {value.toFixed(1)}
        <span className="font-mono text-xs text-white/55">/{max}</span>
      </b>
    </div>
  );
}
