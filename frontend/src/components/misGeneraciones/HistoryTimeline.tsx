import { Fragment, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Cog, PenLine, Sparkles } from "lucide-react";
import { cn } from "../../lib/cn";
import { relativeRunHint } from "../../lib/dateDisplay";
import type { DocumentRevisionItem } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// MIS GENERACIONES · HistoryTimeline
// ─────────────────────────────────────────────────────────────────────────────

export type HistoryTimelineProps = {
  items: DocumentRevisionItem[];
  selectedId: string | null;
  onSelect: (revisionId: string) => void;
  locale: string;
};

/**
 * Línea de tiempo editorial de las revisiones del documento. Estilo
 * git-log: línea vertical continua a la izquierda, bullets enchufados
 * al "tronco", agrupada por dia (Hoy / Ayer / Lunes 22 abr).
 *
 * Cada item tiene icono por author (PenLine usuario, Sparkles LLM,
 * Cog system), eyebrow 'REV N · timeRel', resumen mono del cambio,
 * chip de stats `+W / -W` palabras al margen derecho, y — si vino de
 * un refine LLM — un sello rotulado rotado con el texto del cambio.
 */
export function HistoryTimeline({ items, selectedId, onSelect, locale }: HistoryTimelineProps) {
  const { t } = useTranslation();

  // Mas reciente primero, agrupado por dia. Va ANTES del early return
  // para no violar rules-of-hooks (el hook debe correr en cada render
  // en el mismo orden, sin condicionales previas).
  const groups = useMemo(() => groupByDay([...items].reverse(), locale, t), [items, locale, t]);

  if (items.length === 0) {
    return (
      <p className="font-serif text-sm text-ink-mute italic">
        {t("revisions.timeline.empty")}
      </p>
    );
  }

  return (
    <div className="relative">
      {/* tronco vertical de la timeline */}
      <span
        aria-hidden
        className="pointer-events-none absolute top-3 bottom-3 left-3.5 w-px bg-line"
      />

      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {groups.map((g, gi) => (
          <Fragment key={`group-${gi}`}>
            <li
              className={cn(
                "relative pl-9 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase",
                gi === 0 ? "pt-0 pb-2" : "pt-5 pb-2",
              )}
              aria-hidden
            >
              <span className="-ml-2 bg-[var(--bg)] px-2">{g.label}</span>
            </li>
            {g.items.map((item) => {
              const active = item.id === selectedId;
              const fields = item.change_summary?.updated_fields ?? [];
              const summary = formatChangeSummary(fields, t);
              const rel = relativeRunHint(item.created_at, locale);
              return (
                <li key={item.id} className="relative">
                  <button
                    type="button"
                    onClick={() => onSelect(item.id)}
                    aria-pressed={active}
                    className={cn(
                      "block w-full rounded-sm py-2.5 pr-3 pl-9 text-left transition-colors duration-150",
                      active ? "bg-bg-sunk" : "bg-transparent hover:bg-bg-sunk/40",
                    )}
                  >
                    {/* viñeta con icono del autor, alineada al tronco */}
                    <span
                      aria-hidden
                      className={cn(
                        "absolute top-3 left-1.5 z-[1] inline-flex size-4.5 items-center justify-center rounded-full border bg-[var(--bg)] transition-colors",
                        active
                          ? "border-ink text-ink"
                          : item.author_kind === "llm"
                            ? "border-accent text-accent-ink"
                            : "border-line-strong text-ink-mute",
                      )}
                    >
                      <AuthorIcon kind={item.author_kind} />
                    </span>

                    <div className="flex items-baseline gap-2">
                      <span className="text-ink-2 font-mono text-xxs tracking-caps uppercase">
                        {t("revisions.timeline.revLabel", { n: item.revision })}
                      </span>
                      <span className="font-mono text-xs text-ink-mute">
                        · {t(`revisions.timeline.author.${item.author_kind}`)}
                      </span>
                      {rel ? (
                        <span className="ml-auto font-mono text-xs text-ink-mute">{rel}</span>
                      ) : null}
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-3">
                      {summary ? (
                        <p className="font-mono text-xs text-ink-mute">{summary}</p>
                      ) : (
                        <span />
                      )}
                      <DiffStatChip added={item.words_added} removed={item.words_removed} />
                    </div>
                  </button>
                </li>
              );
            })}
          </Fragment>
        ))}
      </ol>
    </div>
  );
}

/** Bullet icon — pluma para usuario, chispa para LLM, engranaje para sistema. */
function AuthorIcon({ kind }: { kind: DocumentRevisionItem["author_kind"] }) {
  if (kind === "llm") return <Sparkles className="size-2.5" />;
  if (kind === "system") return <Cog className="size-2.5" />;
  return <PenLine className="size-2.5" />;
}

/** Chip mono al margen con + verde / − rojo. Vacío si no hay cambios. */
function DiffStatChip({ added, removed }: { added: number; removed: number }) {
  if (added === 0 && removed === 0) return <span />;
  return (
    <span className="tnum inline-flex shrink-0 items-center gap-1.5 font-mono text-xs">
      {added > 0 ? <span className="text-success">+{added}</span> : null}
      {removed > 0 ? <span className="text-danger">−{removed}</span> : null}
    </span>
  );
}

function formatChangeSummary(
  fields: string[],
  t: (k: string, opts?: Record<string, unknown>) => string,
): string | null {
  if (!fields || fields.length === 0) return null;
  const map: Record<string, string> = {
    body_plain: t("revisions.timeline.field.body"),
    body_editor_json: t("revisions.timeline.field.body"),
    body_aux_json: t("revisions.timeline.field.aux"),
    title: t("revisions.timeline.field.title"),
  };
  const labels = Array.from(new Set(fields.map((f) => map[f] ?? f).filter(Boolean)));
  return labels.join(" · ");
}

/** Agrupa items por día calendar (no por 24h rolling). Headers: Hoy /
 *  Ayer / weekday + dia del mes para fechas de la última semana / fecha
 *  larga para older. */
function groupByDay(
  items: DocumentRevisionItem[],
  locale: string,
  t: (k: string, opts?: Record<string, unknown>) => string,
): { label: string; items: DocumentRevisionItem[] }[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

  const recentFmt = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
  const oldFmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const groups: { label: string; items: DocumentRevisionItem[] }[] = [];
  for (const item of items) {
    const d = item.created_at ? new Date(item.created_at) : null;
    let label: string;
    if (!d || isNaN(d.getTime())) {
      label = "—";
    } else {
      const day = new Date(d);
      day.setHours(0, 0, 0, 0);
      if (day.getTime() === today.getTime()) {
        label = t("revisions.timeline.today");
      } else if (day.getTime() === yesterday.getTime()) {
        label = t("revisions.timeline.yesterday");
      } else if (day >= weekAgo) {
        label = recentFmt.format(d);
      } else {
        label = oldFmt.format(d);
      }
    }
    const last = groups[groups.length - 1];
    if (last && last.label === label) {
      last.items.push(item);
    } else {
      groups.push({ label, items: [item] });
    }
  }
  return groups;
}
