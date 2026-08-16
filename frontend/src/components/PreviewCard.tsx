import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · PreviewCard
// ─────────────────────────────────────────────────────────────────────────────

interface Criterion {
  name: string;
  value: number;
}

export interface PreviewCardNote {
  quote: string;
  body: string;
}

interface PreviewCardProps {
  badge: string;
  category: string;
  storyId: string;
  title: ReactNode;
  excerpt: string;
  criteria: Criterion[];
  avgLabel: string;
  max?: number;
  stampOnMount?: boolean;
  /** Marginalia única (se usa la primera nota). */
  notes?: PreviewCardNote[];
}

/** Barra de rúbrica de 10 celdas: las llenas en `ink`, la pico en `accent`. */
function Track({ value, max }: { value: number; max: number }) {
  return (
    <span className="flex gap-0.5" aria-hidden>
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-1.5 flex-1 rounded-[1px]",
            i < value ? (i === value - 1 ? "bg-accent" : "bg-ink") : "bg-line",
          )}
        />
      ))}
    </span>
  );
}

export function PreviewCard({
  badge,
  category,
  storyId,
  title,
  excerpt,
  criteria,
  avgLabel,
  max = 10,
  stampOnMount = false,
  notes,
}: PreviewCardProps) {
  const avg = criteria.reduce((a, c) => a + c.value, 0) / (criteria.length || 1);
  const categoryHead = category.split("·")[0].trim();
  const categoryRest = category.split("·").slice(1).join("·").trim();
  const note = notes?.[0];

  return (
    <div className="relative pt-3">
      <div
        className={cn(
          "relative rotate-[0.4deg] border border-ink bg-surface shadow-md",
          stampOnMount &&
            "[transform-origin:80%_0%] animate-[stamp-in_520ms_cubic-bezier(0.34,1.56,0.64,1)_both] motion-reduce:animate-none",
        )}
      >
        {/* cinta adhesiva + sello (decorativos) */}
        <span
          aria-hidden
          className="absolute -top-3 left-1/2 h-5.5 w-24 -translate-x-1/2 -rotate-[1.5deg] bg-note-tape shadow-[0_1px_3px_oklch(0_0_0/0.12)]"
        />
        <span className="absolute -top-2.5 right-5 border border-ink bg-bg px-3 font-mono text-xxs tracking-eyebrow whitespace-nowrap text-accent-ink uppercase">
          {badge}
        </span>

        {/* encabezado */}
        <div className="flex items-baseline justify-between gap-3 border-b border-ink bg-bg-sunk px-5 py-3 font-mono text-xxs tracking-widest text-ink-mute uppercase">
          <span>
            <strong className="font-medium text-accent-ink">{categoryHead}</strong>
            {categoryRest ? ` · ${categoryRest}` : null}
          </span>
          <span className="whitespace-nowrap">{storyId}</span>
        </div>

        {/* cuerpo */}
        <div className="px-5 pt-5 pb-4">
          <h3 className="mb-3 max-w-[24ch] font-display text-xl leading-none font-normal tracking-normal text-ink [&_em]:italic">
            {title}
          </h3>
          <p className="m-0 font-serif text-sm leading-relaxed text-pretty text-ink-soft first-letter:float-left first-letter:pt-1 first-letter:pr-2 first-letter:font-display first-letter:text-[2.7em] first-letter:leading-[0.82] first-letter:text-accent-ink first-letter:italic">
            {excerpt}
          </p>
        </div>

        {/* rúbrica de barras */}
        <div className="grid gap-2 border-t border-line-soft px-5 pt-3">
          {criteria.map((c) => (
            <div
              key={c.name}
              className="grid grid-cols-[92px_1fr_36px] items-center gap-3 text-xs"
            >
              <span className="text-ink">{c.name}</span>
              <Track value={c.value} max={max} />
              <span className="tnum text-right font-mono text-xs text-ink-soft">
                {c.value}/{max}
              </span>
            </div>
          ))}
        </div>

        {/* puntaje */}
        <div className="mt-2 flex items-baseline justify-between border-t border-line-soft px-5 pt-3 pb-4">
          <span className="font-mono text-xxs tracking-caps text-ink-mute uppercase">
            {avgLabel}
          </span>
          <span className="tnum font-display text-2xl leading-none font-normal text-accent-ink">
            {avg.toFixed(1)}
            <span className="font-mono text-xs text-ink-mute">/{max}</span>
          </span>
        </div>
      </div>

      {/* marginalia única (decorativa) */}
      {note ? (
        <div
          aria-hidden
          className="relative mx-auto mt-4 w-[88%] -rotate-[0.8deg] bg-[image:var(--note-bg)] px-4 py-3 text-xs text-note-fg shadow-[0_3px_8px_-3px_oklch(0_0_0/0.2)] before:absolute before:-top-1.5 before:left-4.5 before:h-3.5 before:w-11 before:rotate-2 before:bg-note-tape"
        >
          <q className="mb-1 block font-serif text-note-quote italic">{note.quote}</q>
          <span className="font-mono text-xxs tracking-wider">{note.body}</span>
        </div>
      ) : null}
    </div>
  );
}
