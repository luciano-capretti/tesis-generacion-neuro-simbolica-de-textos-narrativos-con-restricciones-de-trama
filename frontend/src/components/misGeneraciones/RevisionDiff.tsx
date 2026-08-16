import { useCallback, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { diffWords } from "diff";
import { cn } from "../../lib/cn";
import { Eyebrow } from "@/components/primitives";
import type { DocumentRevisionDetail } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// MIS GENERACIONES · RevisionDiff
// ─────────────────────────────────────────────────────────────────────────────

export type RevisionDiffProps = {
  current: DocumentRevisionDetail;
  previous: DocumentRevisionDetail | null;
};

/**
 * Diff full-context con minimap a la derecha.
 *
 * Render del cuento completo con:
 *  - palabras agregadas → bg verde suave
 *  - palabras eliminadas → bg rojo suave + line-through
 *  - texto sin cambios → opacity 35% (contexto narrativo, sin distraer)
 *
 * Minimap (estilo VS Code source-control): tira vertical de 12px a la
 * derecha del article. Cada part del diff ocupa una fracción del alto
 * proporcional a su largo en caracteres. Las partes con cambios pintan
 * verde / rojo; las sin cambios quedan transparentes. Click en una
 * banda hace scrollIntoView de la parte correspondiente del cuento.
 *
 * Para rev 0 (creación inicial) renderiza el cuento completo a 100%
 * sin diff ni minimap.
 */
export function RevisionDiff({ current, previous }: RevisionDiffProps) {
  const { t } = useTranslation();
  const partRefs = useRef<Map<number, HTMLElement>>(new Map());
  const setPartRef = useCallback(
    (i: number) => (el: HTMLElement | null) => {
      if (el) partRefs.current.set(i, el);
      else partRefs.current.delete(i);
    },
    [],
  );

  const parts = useMemo(() => {
    if (!previous) return null;
    return diffWords(previous.body_plain, current.body_plain);
  }, [current.body_plain, previous]);

  const titleChanged = previous && (previous.title ?? "") !== (current.title ?? "");
  // aux_json viaja como JSON crudo (`unknown`); leemos solo el conteo de marcas.
  const prevMarks = (previous?.aux_json?.marks as unknown[] | undefined)?.length ?? 0;
  const curMarks = (current.aux_json?.marks as unknown[] | undefined)?.length ?? 0;
  const markDelta = curMarks - prevMarks;

  function scrollToPart(index: number) {
    const el = partRefs.current.get(index);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // Rev 0: creacion inicial sin diff.
  if (!previous) {
    return (
      <article className="rounded-md border border-line bg-surface p-5 sm:p-7">
        <Eyebrow
          tracking="tight"
          rule="h-px w-7 bg-accent"
          className="mb-2 gap-2 text-accent-ink"
        >
          {t("revisions.diff.initialEyebrow")}
        </Eyebrow>
        {current.title ? (
          <h3
            className="mb-4 font-display leading-tight font-normal text-ink italic"
            style={{
              fontSize: "clamp(1.5rem,3vw,2.25rem)",
              letterSpacing: "-0.018em",
            }}
          >
            {current.title}
          </h3>
        ) : null}
        <div className="font-serif text-base leading-relaxed whitespace-pre-wrap text-ink">
          {current.body_plain || (
            <span className="text-ink-mute italic">{t("revisions.diff.emptyBody")}</span>
          )}
        </div>
      </article>
    );
  }

  const hasBodyChanges = !!parts && parts.some((p) => p.added || p.removed);

  return (
    <div className="flex flex-col gap-4">
      {/* cambios fuera del cuerpo (titulo, marcas) */}
      {titleChanged || markDelta !== 0 ? (
        <div className="rounded-md border border-line bg-surface p-3 sm:p-4">
          <Eyebrow tracking="tight" className="mb-1.5 text-ink-mute">
            {t("revisions.diff.metaChanges")}
          </Eyebrow>
          <ul className="text-ink-2 m-0 list-none p-0 font-mono text-xs">
            {titleChanged ? (
              <li className="leading-relaxed">
                <span className="text-ink-mute">{t("revisions.diff.titleLabel")}: </span>
                <span className="text-danger line-through">
                  {previous.title ?? "—"}
                </span>
                <span className="mx-1 text-ink-mute">→</span>
                <span className="text-success">{current.title ?? "—"}</span>
              </li>
            ) : null}
            {markDelta !== 0 ? (
              <li className="leading-relaxed">
                <span className="text-ink-mute">{t("revisions.diff.marksLabel")}: </span>
                <span
                  className={
                    markDelta > 0 ? "text-success" : "text-danger"
                  }
                >
                  {markDelta > 0 ? `+${markDelta}` : markDelta}
                </span>
                <span className="ml-1.5 text-ink-mute">
                  ({prevMarks} → {curMarks})
                </span>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      {/* Diff full-context + minimap. El layout es grid 2 col: article
          ancho variable + minimap fijo 12px. align-stretch hace que
          la altura del minimap matche la del article. */}
      <div className="rounded-md border border-line bg-surface p-5 sm:p-7">
        <Eyebrow tracking="tight" rule="h-px w-7 bg-accent" className="mb-3 gap-2 text-ink-mute">
          {t("revisions.diff.bodyEyebrow")}
        </Eyebrow>

        {parts && hasBodyChanges ? (
          <div className="grid grid-cols-[minmax(0,1fr)_14px] items-stretch gap-4">
            <article className="font-serif text-base leading-relaxed whitespace-pre-wrap text-ink">
              {parts.map((p, i) => {
                if (p.added) {
                  return (
                    <ins
                      key={i}
                      ref={setPartRef(i)}
                      className="rounded-xs bg-success/22 px-0.5 text-ink no-underline"
                    >
                      {p.value}
                    </ins>
                  );
                }
                if (p.removed) {
                  return (
                    <del
                      key={i}
                      ref={setPartRef(i)}
                      className="rounded-xs bg-danger/22 px-0.5 text-ink/85 line-through decoration-danger decoration-1 underline-offset-[3px]"
                    >
                      {p.value}
                    </del>
                  );
                }
                return (
                  <span
                    key={i}
                    ref={setPartRef(i)}
                    // Texto sin cambios atenuado pero legible en ambos
                    // modos. Antes era opacity-35 sobre text-ink, lo
                    // que en dark mode se hundia bajo el bg-sunk. Uso
                    // text-ink-mute (var contextual) que escala bien.
                    className="text-ink-mute"
                  >
                    {p.value}
                  </span>
                );
              })}
            </article>

            <DiffMinimap
              parts={parts}
              onJump={scrollToPart}
              ariaLabel={t("revisions.diff.minimapAria")}
            />
          </div>
        ) : (
          <p className="font-serif text-sm text-ink-mute italic">
            {t("revisions.diff.noBodyChange")}
          </p>
        )}
      </div>
    </div>
  );
}

type DiffPart = { value: string; added?: boolean; removed?: boolean };

function DiffMinimap({
  parts,
  onJump,
  ariaLabel,
}: {
  parts: DiffPart[];
  onJump: (index: number) => void;
  ariaLabel: string;
}) {
  // Pesos: cada parte ocupa una fracción vertical proporcional a su
  // largo en caracteres. Mínimo 1 char para que partes muy chicas
  // sigan teniendo un sliver visible.
  return (
    <aside
      aria-label={ariaLabel}
      className="sticky top-4 flex h-full max-h-150 min-h-45 flex-col self-start overflow-hidden rounded-xs bg-bg-sunk"
    >
      {parts.map((p, i) => {
        const weight = Math.max(1, p.value.length);
        const isChange = !!p.added || !!p.removed;
        return (
          <button
            key={i}
            type="button"
            tabIndex={isChange ? 0 : -1}
            aria-hidden={!isChange}
            onClick={isChange ? () => onJump(i) : undefined}
            style={{ flex: weight }}
            className={cn(
              "m-0 block w-full p-0 transition duration-150",
              p.added
                ? "cursor-pointer bg-success hover:brightness-110"
                : p.removed
                  ? "cursor-pointer bg-danger hover:brightness-110"
                  : "cursor-default bg-transparent",
            )}
          />
        );
      })}
    </aside>
  );
}
