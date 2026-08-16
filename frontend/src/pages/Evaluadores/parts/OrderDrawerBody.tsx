import { useTranslation } from "react-i18next";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { ReviewBlock, ReviewPair } from "@/components";
import { cn } from "@/lib/cn";
import type { AoiInfo } from "@/types/api";
import type { EvaluadorConfigForm } from "@/schemas/evaluador-config";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUADORES · OrderDrawerBody
// ─────────────────────────────────────────────────────────────────────────────

export interface OrderDrawerBodyProps {
  form: UseFormReturn<EvaluadorConfigForm>;
  modeLabel: string;
  arcLabel: string;
  activeAoisArr: AoiInfo[];
}

/**
 * Cuerpo del drawer "Vista del pedido" de Evaluadores: resumen del modo,
 * género, arco, trama, elenco y AOIs. Los átomos `ReviewPair`/`ReviewBlock`
 * son compartidos con /requerimiento (`@/components/FormReview`).
 */
export function OrderDrawerBody({ form, modeLabel, arcLabel, activeAoisArr }: OrderDrawerBodyProps) {
  const { t } = useTranslation();
  const control = form.control;
  const mode = useWatch({ control, name: "mode" });
  const genre = useWatch({ control, name: "genre" });
  const plotText = useWatch({ control, name: "plotText" });
  const chars = useWatch({ control, name: "chars" });

  return (
    <div>
      <ReviewPair label={t("ev.preview.mode")}>
        <em className="font-display text-base tracking-tight text-accent-ink italic">{modeLabel}</em>
        <span className="ml-2 font-mono text-xs tracking-wider text-ink-soft">{mode}</span>
      </ReviewPair>
      <ReviewPair label={t("ev.preview.genre")}>
        <span className="font-serif text-ink">{genre || t("ev.preview.emDash")}</span>
      </ReviewPair>
      <ReviewPair label={t("ev.preview.arc")}>
        <em className="font-display text-base tracking-tight text-accent-ink italic">{arcLabel}</em>
      </ReviewPair>

      {plotText && (
        <ReviewBlock label={t("ev.preview.plot")} meta={`${plotText.length}c`}>
          <p className="m-0 border-l border-accent pl-3 font-serif text-sm leading-relaxed text-ink-soft italic">
            {plotText}
          </p>
        </ReviewBlock>
      )}

      {chars.some((c) => c.name.trim() || c.role.trim()) && (
        <ReviewBlock label={t("ev.preview.chars")} meta={chars.length}>
          <ul className="grid list-none gap-2.5 p-0">
            {chars.map((c) => {
              // maxTrait ya es entero 1–5 → cantidad de segmentos llenos.
              const filledCount = Math.max(...Object.values(c.traits));
              return (
                <li
                  key={c.id}
                  className="grid grid-cols-[1fr_auto] items-baseline gap-3 border-b border-dashed border-line-soft pb-2 last:border-0 last:pb-0"
                >
                  <div>
                    <strong className="block font-display text-base tracking-tight text-ink italic">
                      {c.name || t("ev.preview.noName")}
                    </strong>
                    <small className="mt-0.5 block font-mono text-xxs tracking-caps text-ink-mute uppercase">
                      {c.isProtagonist ? t("ev.preview.protagonist") : c.role || t("ev.preview.secondary")}
                    </small>
                  </div>
                  {mode === "4" ? (
                    <div
                      className="flex h-1 w-15 gap-0.5"
                      title={t("character.statTitle", { n: filledCount })}
                    >
                      {Array.from({ length: 5 }, (_, i) => (
                        <span key={i} className={cn("flex-1", i < filledCount ? "bg-ink" : "bg-line")} />
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </ReviewBlock>
      )}

      {activeAoisArr.length > 0 && (
        <ReviewBlock label={t("ev.preview.aois")} meta={activeAoisArr.length}>
          <div className="flex flex-wrap gap-1">
            {activeAoisArr.map((a) => (
              <span
                key={a.id}
                className="bg-ink px-1.5 py-0.5 font-mono text-xxs tracking-wider text-bg"
              >
                {a.name}
              </span>
            ))}
          </div>
        </ReviewBlock>
      )}
    </div>
  );
}
