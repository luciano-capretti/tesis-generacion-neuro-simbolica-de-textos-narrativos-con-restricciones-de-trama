import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Controller, type UseFormReturn } from "react-hook-form";
import { FormSection, ModeCards, type ModeCardOption } from "@/components";
import type { EvaluadorConfigForm } from "@/schemas/evaluador-config";
import type { EvMode } from "../shared";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUADORES · ModoStep
// ─────────────────────────────────────────────────────────────────────────────

export interface ModoStepProps {
  form: UseFormReturn<EvaluadorConfigForm>;
  modeToggleOptions: [{ value: EvMode; label: string }, { value: EvMode; label: string }];
  mode: EvMode;
}

export function ModoStep({ form, modeToggleOptions, mode }: ModoStepProps) {
  const { t } = useTranslation();

  // El label es "Modo N · Descriptor" (req.modeNames); la ficha ya muestra
  // "Modo N" en su eyebrow, así que el nombre es solo el descriptor.
  const modeCardOptions = useMemo<ModeCardOption<EvMode>[]>(
    () =>
      modeToggleOptions.map((o) => {
        const [, descriptor] = o.label.split("·");
        return {
          id: o.value,
          eyebrow: t("req.modeCard.eyebrow", { n: o.value }),
          name: (descriptor ?? o.label).trim(),
        };
      }),
    [modeToggleOptions, t],
  );

  return (
    <FormSection num="01" name={t("ev.sections.modo.name")} hint={t("ev.sections.modo.hint")}>
      <div className="grid gap-1.5">
        <p className="text-sm font-medium text-ink">{t("ev.fields.mode")}</p>
        <Controller
          control={form.control}
          name="mode"
          render={({ field }) => (
            <ModeCards<EvMode>
              value={field.value}
              onChange={field.onChange}
              options={modeCardOptions}
              ariaLabel={t("ev.fields.mode")}
              className="grid-cols-2"
            />
          )}
        />
        <p className="mt-2.5 max-w-208 font-mono text-xxs leading-normal tracking-widest whitespace-pre-wrap text-ink-mute">
          {t(`req.modeDesc.${mode}`)}
        </p>
      </div>
    </FormSection>
  );
}
