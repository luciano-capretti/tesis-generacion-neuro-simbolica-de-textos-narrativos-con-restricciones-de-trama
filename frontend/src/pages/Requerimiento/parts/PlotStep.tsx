import { useTranslation } from "react-i18next";
import type { UseFormReturn } from "react-hook-form";
import { cn } from "@/lib/cn";
import { PresetSwitcher } from "@/components/PresetSwitcher";
import { Field, Textarea } from "@/components/primitives";
import { isComparisonMode } from "@/lib/storyModes";
import type { EvaluatorPreset } from "@/types/api";
import type { StoryRequestForm } from "@/schemas/story-request";
import { FormSection } from "@/components";

// ─────────────────────────────────────────────────────────────────────────────
// REQUERIMIENTO · PlotStep
// ─────────────────────────────────────────────────────────────────────────────

export interface PlotStepProps {
  form: UseFormReturn<StoryRequestForm>;
  interleavingPresets: EvaluatorPreset[];
  selectedInterleavingPresetId: string | null;
  applyInterleavingPreset: (id: string) => void;
}

export function PlotStep({
  form,
  interleavingPresets,
  selectedInterleavingPresetId,
  applyInterleavingPreset,
}: PlotStepProps) {
  const { t } = useTranslation();
  const mode = form.watch("mode");
  const plotText = form.watch("plotText");
  return (
    <FormSection
      num="02"
      name={t("req.sections.plot.name")}
      hint={
        mode === "0"
          ? t("req.sections.plot.hintMode0")
          : mode === "1"
            ? t("req.sections.plot.hintMode1")
            : t("req.sections.plot.hint")
      }
    >
      <div>
        {/* Switcher de presets de interleaving solo en mode 0/3/4.
            Para mode 1/2 ya existe el dropdown de "experiments" (data.py)
            que cubre el plot-schema pipeline. */}
        {(mode === "0" || isComparisonMode(mode)) && (
          <PresetSwitcher
            presets={interleavingPresets}
            selectedId={selectedInterleavingPresetId}
            onApply={applyInterleavingPreset}
            i18nPrefix="req.fields"
            selectId="f-interleaving-preset"
            allowEmpty
          />
        )}
        <Field.Root id="f-plot" variant="inset" className="mb-0">
          <Field.Label>{t("req.fields.plotLabel")}</Field.Label>
          <Field.Control>
            {/* field-sizing:content = autosize nativo (crece con el texto);
                `rows` queda como altura mínima. max-h evita que tome toda la
                pantalla en tramas muy largas. */}
            <Textarea
              rows={mode === "0" ? 8 : 3}
              {...form.register("plotText")}
              placeholder={t("req.fields.plotPlaceholder")}
              className="max-h-[60vh] [field-sizing:content]"
            />
          </Field.Control>
          <div className="flex justify-end px-3 pb-1.5">
            <span
              className={cn(
                "font-mono text-xxs tracking-widest",
                plotText.length > 100 ? "text-accent-ink" : "text-ink-mute",
              )}
            >
              {t("req.fields.plotChars", { count: plotText.length })}
            </span>
          </div>
        </Field.Root>
      </div>
    </FormSection>
  );
}
