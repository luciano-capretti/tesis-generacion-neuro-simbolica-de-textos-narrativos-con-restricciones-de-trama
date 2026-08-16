import { useTranslation } from "react-i18next";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { cn } from "@/lib/cn";
import { FormSection } from "@/components";
import { PresetSwitcher } from "@/components/PresetSwitcher";
import { Field, Textarea } from "@/components/primitives";
import type { EvaluatorPreset } from "@/types/api";
import type { EvaluadorConfigForm } from "@/schemas/evaluador-config";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUADORES · PlotStep
// ─────────────────────────────────────────────────────────────────────────────

export interface PlotStepProps {
  form: UseFormReturn<EvaluadorConfigForm>;
  presets: EvaluatorPreset[];
  selectedPresetId: string | null;
  applyPreset: (id: string) => void;
}

export function PlotStep({ form, presets, selectedPresetId, applyPreset }: PlotStepProps) {
  const { t } = useTranslation();
  const plotText = useWatch({ control: form.control, name: "plotText" });
  return (
    <FormSection num="02" name={t("ev.sections.plot.name")} hint={t("ev.sections.plot.hint")}>
      <PresetSwitcher
        presets={presets}
        selectedId={selectedPresetId}
        onApply={applyPreset}
        i18nPrefix="ev.fields"
        selectId="ev-preset"
      />

      <Field.Root id="ev-plot" variant="inset" className="mb-0">
        <Field.Label>{t("ev.fields.plot")}</Field.Label>
        <Field.Control>
          <Textarea rows={4} placeholder={t("ev.fields.plotPlaceholder")} {...form.register("plotText")} />
        </Field.Control>
        <div className="flex justify-end px-3 pb-1.5">
          <span
            className={cn(
              "font-mono text-xxs tracking-widest",
              plotText.length > 100 ? "text-accent-ink" : "text-ink-mute",
            )}
          >
            {t("ev.fields.plotChars", { count: plotText.length })}
          </span>
        </div>
      </Field.Root>
    </FormSection>
  );
}
