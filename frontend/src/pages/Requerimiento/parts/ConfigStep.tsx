import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Controller, type UseFormReturn } from "react-hook-form";
import { SelectDropdown } from "@/components/SelectDropdown";
import { Field } from "@/components/primitives";
import { isComparisonMode, modeHasGenMethod } from "@/lib/storyModes";
import type { StoryRequestForm } from "@/schemas/story-request";
import { FormSection, ModeCards, TemperatureDial, type ModeCardOption } from "@/components";

// ─────────────────────────────────────────────────────────────────────────────
// REQUERIMIENTO · ConfigStep
// ─────────────────────────────────────────────────────────────────────────────

interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

export interface ConfigStepProps {
  form: UseFormReturn<StoryRequestForm>;
  modeOptions: SelectOption[];
  modelOptions: SelectOption[];
  judgeModelOptions: SelectOption[];
  genMethodOptions: SelectOption[];
  strategyBaseOptions: SelectOption[];
  modeHelpText: string;
}

export function ConfigStep({
  form,
  modeOptions,
  modelOptions,
  judgeModelOptions,
  genMethodOptions,
  strategyBaseOptions,
  modeHelpText,
}: ConfigStepProps) {
  const { t } = useTranslation();
  const mode = form.watch("mode");

  // El label de modeOptions es "Modo N · Descriptor" (req.modeNames); la ficha
  // ya muestra "Modo N" en su eyebrow, así que el nombre es solo el descriptor.
  // Fallback: sin "·" → todo el string es el nombre.
  const modeCardOptions = useMemo<ModeCardOption[]>(
    () =>
      modeOptions.map((o) => {
        const [, descriptor] = o.label.split("·");
        return {
          id: o.value,
          eyebrow: t("req.modeCard.eyebrow", { n: o.value }),
          name: (descriptor ?? o.label).trim(),
        };
      }),
    [modeOptions, t],
  );

  return (
    <FormSection
      num="01"
      name={t("req.sections.config.name")}
      hint={
        mode === "0"
          ? t("req.sections.config.hintMode0")
          : mode === "1"
            ? t("req.sections.config.hintMode1")
            : t("req.sections.config.hint")
      }
    >
      <div>
        <div className="grid gap-1.5">
          <span className="text-sm font-medium text-ink">{t("req.fields.mode")}</span>
          <Controller
            control={form.control}
            name="mode"
            render={({ field }) => (
              <ModeCards
                value={field.value}
                onChange={field.onChange}
                options={modeCardOptions}
                ariaLabel={t("req.fields.mode")}
                className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
              />
            )}
          />
        </div>

        {mode === "0" ? (
          <p className="mt-2.5 max-w-208 font-mono text-xxs leading-normal tracking-widest text-ink-mute">
            {t("req.mode0Caption")}
          </p>
        ) : mode === "1" ? (
          <p className="mt-2.5 max-w-208 font-mono text-xxs leading-normal tracking-widest text-ink-mute">
            {t("req.mode1Caption")}
          </p>
        ) : modeHelpText ? (
          <p className="mt-2.5 max-w-208 font-mono text-xxs leading-normal tracking-widest whitespace-pre-wrap text-ink-mute">
            {modeHelpText}
          </p>
        ) : null}

        <div className="mt-5 mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 [&>*]:min-w-0">
          <Field.Root id="f-model" variant="inset">
            <Field.Label>{t("req.fields.model")}</Field.Label>
            <Controller
              control={form.control}
              name="model"
              render={({ field }) => (
                <SelectDropdown
                  id="f-model"
                  value={field.value}
                  options={modelOptions}
                  onChange={field.onChange}
                  ariaLabel={t("req.fields.model")}
                />
              )}
            />
          </Field.Root>
          <Field.Root id="f-judge-model" variant="inset">
            <Field.Label>{t("req.fields.judgeModel")}</Field.Label>
            <Controller
              control={form.control}
              name="judgeModel"
              render={({ field }) => (
                <SelectDropdown
                  id="f-judge-model"
                  value={field.value}
                  options={judgeModelOptions}
                  onChange={field.onChange}
                  ariaLabel={t("req.fields.judgeModel")}
                />
              )}
            />
          </Field.Root>
        </div>

        {modeHasGenMethod(mode) && (
          <Field.Root id="f-gen-method" variant="inset" className="mb-3">
            <Field.Label>{t("req.fields.genMethod")}</Field.Label>
            <Controller
              control={form.control}
              name="generationMethod"
              render={({ field }) => (
                <SelectDropdown
                  id="f-gen-method"
                  value={field.value}
                  options={genMethodOptions}
                  onChange={field.onChange}
                  ariaLabel={t("req.fields.genMethod")}
                />
              )}
            />
          </Field.Root>
        )}

        <Controller
          control={form.control}
          name="temperature"
          render={({ field }) => (
            <TemperatureDial
              value={field.value}
              onChange={field.onChange}
              label={t("req.fields.temperature")}
              minLabel={t("req.fields.temperatureMin")}
              maxLabel={t("req.fields.temperatureMax")}
              className="mb-3 max-w-md"
            />
          )}
        />

        {mode !== "0" && !isComparisonMode(mode) && (
          <Field.Root id="f-strategy-base" variant="inset" className="mb-0">
            <Field.Label>{t("req.fields.strategyBase")}</Field.Label>
            <Controller
              control={form.control}
              name="strategyBase"
              render={({ field }) => (
                <SelectDropdown
                  id="f-strategy-base"
                  value={field.value}
                  options={strategyBaseOptions}
                  onChange={field.onChange}
                  ariaLabel={t("req.fields.strategyBase")}
                />
              )}
            />
          </Field.Root>
        )}
      </div>
    </FormSection>
  );
}
