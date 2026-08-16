import { memo, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { MyEvaluationItem } from "@/types/api";
import { spineTheme } from "../../lib/spineTheme";
import { titleFromStory } from "../../lib/storyDisplay";
import { Eyebrow } from "@/components/primitives";
import { toRoman } from "../story-book/splitIntoPages";
import { AppQuill } from "../story-book/AppQuill";
import { cn } from "../../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUACIÓN · EvaluatedCoversGrid
// ─────────────────────────────────────────────────────────────────────────────

const CRITERIA_KEYS = [
  "sensicality",
  "novelty",
  "pragmaticality",
  "desarrollo_personajes",
  "cierre_resolucion",
] as const;

/** Altura variable (mosaico) un pelo más estirada que antes → look de
 *  libro real con aspect ratio ~1.5. */
function coverHeight(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = ((h * 31) ^ id.charCodeAt(i)) >>> 0;
  const steps = [340, 370, 400, 430, 460, 490];
  return steps[h % steps.length];
}

function formatYearRoman(iso: string | null | undefined): string {
  const y = iso ? new Date(iso).getFullYear() : new Date().getFullYear();
  return toRoman(y);
}

type CoverCardProps = {
  item: MyEvaluationItem;
  serial: string;
};

function CoverCardInner({ item, serial }: CoverCardProps) {
  const { t } = useTranslation();
  const theme = spineTheme(item.id, item.mode_id);
  const title = titleFromStory(item.preview, item.run_id);
  const height = coverHeight(item.id);
  const yearRoman = formatYearRoman(item.evaluated_at ?? item.created_at);
  const avgStr = item.avg != null ? item.avg.toFixed(1).replace(".", ",") : null;

  const cssVars = {
    "--cover-bg": theme.bg,
    "--cover-foil": theme.foil,
    "--cover-rule": theme.rule,
    "--cover-band": theme.band,
  } as CSSProperties;

  const hasNotes = Boolean(item.notes) || item.mark_notes.length > 0;
  // 3 primeras notas de marcas para no desbordar; el resto lo sumamos
  // al contador textual al final.
  const visibleMarkNotes = item.mark_notes.slice(0, 3);
  const extraNotes = item.mark_notes.length - visibleMarkNotes.length;

  return (
    <Link
      to={`/mis-generaciones/${item.id}`}
      aria-label={title}
      title={title}
      className={cn(
        "eval-card group relative mb-5 block break-inside-avoid outline-none",
        "rounded-sm",
        "focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
        "focus-visible:ring-offset-bg",
      )}
      style={{
        ...cssVars,
        height: `${height}px`,
        /* perspective para que el rotateY del cover se vea en 3D */
        perspective: "1200px",
      }}
    >
      {/* panel de evaluación (detrás de la tapa) */}
      <aside
        aria-hidden
        className={cn(
          "eval-card__panel absolute inset-0 flex flex-col overflow-hidden rounded-sm",
          "border border-line bg-surface px-5 py-5",
          "text-ink",
          "shadow-[inset_0_0_0_1px_oklch(0_0_0_/_0.04)]",
        )}
      >
        <Eyebrow tracking="tight" className="m-0 flex items-center gap-2 text-accent-ink">
          <span aria-hidden className="inline-block size-1.5 rounded-full bg-accent" />
          {t("eval.hoverEvaluation")}
        </Eyebrow>
        <h4 className="m-0 mt-1 mb-3 font-display text-lg leading-none tracking-tight text-ink italic">
          {title}
        </h4>

        {/* rúbrica */}
        <ul className="m-0 grid list-none gap-1.5 p-0">
          {CRITERIA_KEYS.map((k) => {
            const score = item.scores[k] ?? 0;
            return (
              <li key={k} className="grid grid-cols-[1fr_auto] items-center gap-2 py-0.5">
                <span className="text-ink-2 font-serif text-xs">
                  {t(`eval.criteria.${k}`, { defaultValue: k })}
                </span>
                <span className="flex items-center gap-2">
                  <span aria-hidden className="flex gap-0.5">
                    {Array.from({ length: item.max }).map((_, i) => (
                      <span
                        key={i}
                        className="h-[7px] w-[3px] rounded-[1px]"
                        style={{
                          background: i < score ? "var(--cover-bg)" : "var(--line-soft)",
                        }}
                      />
                    ))}
                  </span>
                  <span className="text-ink-2 w-4.5 text-right font-mono text-mini tabular-nums">
                    {score}
                  </span>
                </span>
              </li>
            );
          })}
          <li className="mt-1 grid grid-cols-[1fr_auto] items-center gap-2 border-t border-line-soft pt-2">
            <span className="font-mono text-mini tracking-caps text-ink-mute uppercase">
              {t("eval.hoverAvg")}
            </span>
            <span className="inline-flex items-baseline gap-1 font-display text-accent-ink italic">
              <strong className="text-lg" style={{ fontWeight: 500 }}>
                {avgStr ?? "—"}
              </strong>
              <span className="text-mini opacity-70">/{item.max}</span>
            </span>
          </li>
        </ul>

        {/* Notas al margen + generales — los mostramos en orden:
            generales primero (si entran) y luego marks. */}
        {hasNotes ? (
          <div className="mt-3 min-h-0 flex-1 overflow-hidden border-t border-line-soft pt-2">
            <p className="m-0 mb-1 font-mono text-mini tracking-caps text-ink-mute uppercase">
              {t("eval.hoverNotes")}
            </p>
            <div className="text-ink-2 m-0 space-y-1 overflow-hidden font-serif text-xs leading-normal">
              {item.notes ? (
                <p className="m-0 line-clamp-2 italic" style={{ color: "var(--ink)" }}>
                  “{item.notes}”
                </p>
              ) : null}
              {visibleMarkNotes.map((n, i) => (
                <p key={i} className="m-0 line-clamp-2 border-l-2 border-[var(--cover-bg)] pl-2">
                  {n}
                </p>
              ))}
              {extraNotes > 0 ? (
                <p className="m-0 font-mono text-mini tracking-caps text-ink-mute uppercase">
                  +{extraNotes} {t("eval.hoverMoreNotes")}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="mt-3 border-t border-line-soft pt-2 font-serif text-xs text-ink-mute italic">
            {t("eval.hoverNoNotes")}
          </p>
        )}
      </aside>

      {/* hardcover (tapa que se abre al hover) */}
      <article
        className={cn(
          "eval-card__cover relative h-full w-full overflow-hidden rounded-sm",
          "transition-transform duration-520 ease-smooth",
          "shadow-card",
          "motion-reduce:transition-none",
        )}
        style={{
          color: "oklch(0.98 0.015 85)",
          background: `
            radial-gradient(ellipse at 30% 0%, oklch(1 0 0 / 0.06) 0%, transparent 55%),
            linear-gradient(135deg,
              color-mix(in oklch, var(--cover-bg), white 4%) 0%,
              color-mix(in oklch, var(--cover-bg), black 20%) 100%
            )
          `,
          boxShadow:
            "inset -16px 0 28px oklch(0 0 0 / 0.28), inset 2px 2px 0 oklch(1 0 0 / 0.10), inset 0 -2px 0 oklch(0 0 0 / 0.22)",
          /* Abrir la tapa como un libro: bisagra en el lomo (izquierda). */
          transformOrigin: "left center",
          backfaceVisibility: "hidden",
        }}
      >
        {/* canto del lomo a la izquierda */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 z-[1] w-2.5"
          style={{
            background:
              "linear-gradient(90deg, oklch(0 0 0 / 0.38) 0%, oklch(0 0 0 / 0.15) 40%, oklch(0 0 0 / 0) 100%)",
          }}
        />

        {/* marco interior */}
        <div
          className={cn(
            "relative z-[1] mx-3 my-3.5 flex h-[calc(100%-28px)] flex-col",
            "gap-2 overflow-hidden rounded-xs",
            "border border-white/28",
            "px-3 pt-3 pb-3",
            "shadow-[inset_0_0_0_1px_oklch(0_0_0_/_0.08)]",
          )}
        >
          <div className="flex flex-col items-center gap-1 border-b border-white/22 pb-2">
            <div
              className={cn(
                "grid size-6.5 place-items-center rounded-full",
                "border border-white/45",
                "bg-black/14 text-book-paper",
                "shadow-[inset_0_1px_0_oklch(1_0_0_/_0.15)]",
              )}
              aria-hidden
            >
              <AppQuill size={14} />
            </div>
            <p className="m-0 text-center font-mono text-micro tracking-book text-white/82 uppercase">
              Taller · de · cuentos
            </p>
            <p className="m-0 font-mono text-micro tracking-eyebrow text-white/66 uppercase">
              {serial} · {yearRoman}
            </p>
          </div>

          <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center py-2">
            <h3
              className={cn(
                "m-0 text-center font-display font-normal text-balance",
                "leading-none tracking-tight",
                "text-book-paper",
                "[text-shadow:0_1px_0_oklch(0_0_0_/_0.14)]",
                "py-[0.1em]",
              )}
              style={{
                fontSize: height >= 440 ? "24px" : height >= 400 ? "21px" : "18px",
              }}
            >
              {title}
            </h3>
            <svg
              viewBox="0 0 64 12"
              aria-hidden
              className="mt-3 h-2.5 w-11.5 text-white/75 opacity-55"
            >
              <path
                d="M0 6 H24 M40 6 H64"
                stroke="currentColor"
                strokeWidth={0.9}
                strokeLinecap="round"
              />
              <circle cx="32" cy="6" r="1.6" fill="currentColor" />
              <circle cx="27" cy="6" r="0.8" fill="currentColor" />
              <circle cx="37" cy="6" r="0.8" fill="currentColor" />
            </svg>
          </div>

          <div className="flex w-full items-center justify-between gap-2 border-t border-white/22 pt-2 font-mono text-micro tracking-caps text-white/60 uppercase">
            <span className="truncate">{item.mode_id ?? "—"}</span>
            {item.model ? <span className="truncate">{item.model}</span> : <span />}
          </div>
        </div>

        {avgStr ? (
          <div
            aria-hidden
            className={cn(
              "absolute top-2 right-2 z-[2] grid place-items-center",
              "size-11 rotate-6 rounded-full",
              "font-display italic",
              "shadow-[inset_-3px_-4px_6px_oklch(0_0_0_/_0.25),inset_2px_2px_3px_oklch(1_0_0_/_0.18),0_3px_8px_oklch(0_0_0_/_0.25)]",
            )}
            style={{
              background:
                "radial-gradient(circle at 35% 30%, oklch(0.68 0.18 25) 0%, oklch(0.48 0.15 28) 55%, oklch(0.32 0.12 28) 100%)",
              color: "oklch(0.96 0.02 85)",
            }}
          >
            <span className="flex items-baseline gap-px leading-none">
              <strong className="text-sm" style={{ fontWeight: 500 }}>
                {avgStr}
              </strong>
              <span className="text-micro opacity-80">/{item.max}</span>
            </span>
          </div>
        ) : null}
      </article>
    </Link>
  );
}

const CoverCard = memo(CoverCardInner);

export type EvaluatedCoversGridProps = {
  items: MyEvaluationItem[];
  total: number;
  className?: string;
};

export function EvaluatedCoversGrid({ items, total, className }: EvaluatedCoversGridProps) {
  return (
    <div
      className={cn(
        "columns-[260px] gap-5 [column-fill:balance] max-sm:columns-1 max-sm:gap-3",
        className,
      )}
    >
      {items.map((it, i) => (
        <CoverCard
          key={it.id}
          item={it}
          serial={`№ REQ-${String(Math.max(1, total - i)).padStart(3, "0")}`}
        />
      ))}
    </div>
  );
}
