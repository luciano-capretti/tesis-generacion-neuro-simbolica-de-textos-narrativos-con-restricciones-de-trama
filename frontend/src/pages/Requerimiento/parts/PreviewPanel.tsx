import { useTranslation } from "react-i18next";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { ReviewBlock, ReviewPair } from "@/components";
import { Field, Input } from "@/components/primitives";
import { cn } from "@/lib/cn";
import { isComparisonMode } from "@/lib/storyModes";
import type { AoiInfo } from "@/types/api";
import type { StoryRequestForm } from "@/schemas/story-request";

// ─────────────────────────────────────────────────────────────────────────────
// REQUERIMIENTO · PreviewPanel
// ─────────────────────────────────────────────────────────────────────────────

export interface OrderDrawerBodyProps {
  form: UseFormReturn<StoryRequestForm>;
  modeLabel: string;
  activeAoisArr: AoiInfo[];
}

/**
 * Cuerpo del drawer "Vista del pedido": resumen en pares clave/valor + título
 * del cuento + trama citada + elenco + AOIs. Los átomos `ReviewPair`/`ReviewBlock`
 * son compartidos con /evaluadores (`@/components/FormReview`).
 */
export function OrderDrawerBody({ form, modeLabel, activeAoisArr }: OrderDrawerBodyProps) {
  const { t } = useTranslation();
  const control = form.control;
  const mode = useWatch({ control, name: "mode" });
  const model = useWatch({ control, name: "model" });
  const judgeModel = useWatch({ control, name: "judgeModel" });
  const strategyBase = useWatch({ control, name: "strategyBase" });
  const plotText = useWatch({ control, name: "plotText" });
  const chars = useWatch({ control, name: "chars" });

  return (
    <div>
      <ReviewPair label={t("req.preview.mode")}>
        <em className="font-display text-base tracking-tight text-accent-ink italic">{modeLabel}</em>
        <span className="ml-2 font-mono text-xs tracking-wider text-ink-soft">{mode}</span>
      </ReviewPair>
      <ReviewPair label={t("req.preview.model")}>
        <span className="font-mono text-xs tracking-wider text-ink-soft">
          {model || t("req.preview.defaultModel")}
        </span>
      </ReviewPair>
      <ReviewPair label={t("req.preview.judgeModel")}>
        <span className="font-mono text-xs tracking-wider text-ink-soft">
          {judgeModel || t("req.preview.defaultModel")}
        </span>
      </ReviewPair>
      {mode !== "0" && (
        <ReviewPair label={t("req.preview.strategy")}>
          <em className="font-display text-base tracking-tight text-accent-ink italic">
            {isComparisonMode(mode)
              ? t("req.preview.allStrategies")
              : (strategyBase ?? t("req.preview.emDash"))}
          </em>
        </ReviewPair>
      )}

      <Field.Root id="req-story-title" variant="inset" className="mt-4 mb-5">
        <Field.Label>{t("req.fields.storyTitle")}</Field.Label>
        <Field.Control>
          <Input
            type="text"
            maxLength={200}
            {...form.register("storyTitle")}
            placeholder={t("req.fields.storyTitlePlaceholder")}
            autoComplete="off"
          />
        </Field.Control>
        <Field.Description>{t("req.fields.storyTitleHint")}</Field.Description>
      </Field.Root>

      {plotText && (
        <ReviewBlock label={t("req.preview.plot")} meta={`${plotText.length}c`}>
          <p className="m-0 border-l border-accent pl-3 font-serif text-sm leading-relaxed text-ink-soft italic">
            {plotText}
          </p>
        </ReviewBlock>
      )}

      {mode !== "0" && mode !== "1" && chars.some((c) => c.name.trim() || c.role.trim()) && (
        <ReviewBlock label={t("req.preview.chars")} meta={chars.length}>
          <ul className="grid list-none gap-2.5 p-0">
            {chars.map((c) => {
              // maxTrait ya es entero 1–5 → es directamente la cantidad de segmentos llenos.
              const filledCount = Math.max(...Object.values(c.traits));
              return (
                <li
                  key={c.id}
                  className="grid grid-cols-[1fr_auto] items-baseline gap-3 border-b border-dashed border-line-soft pb-2 last:border-0 last:pb-0"
                >
                  <div>
                    <strong className="block font-display text-base tracking-tight text-ink italic">
                      {c.name || t("req.preview.noName")}
                    </strong>
                    <small className="mt-0.5 block font-mono text-xxs tracking-caps text-ink-mute uppercase">
                      {c.isProtagonist
                        ? t("req.preview.protagonist")
                        : c.role || t("req.preview.secondary")}
                    </small>
                  </div>
                  {mode === "4" ? (
                    <div
                      className="flex h-1 w-15 gap-0.5"
                      title={t("character.statTitle", { n: filledCount })}
                    >
                      {Array.from({ length: 5 }, (_, i) => (
                        <span
                          key={i}
                          className={cn("flex-1", i < filledCount ? "bg-ink" : "bg-line")}
                        />
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </ReviewBlock>
      )}

      {mode !== "0" && activeAoisArr.length > 0 && (
        <ReviewBlock label={t("req.preview.aois")} meta={activeAoisArr.length}>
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
