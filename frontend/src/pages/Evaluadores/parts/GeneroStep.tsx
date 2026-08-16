import { useTranslation } from "react-i18next";
import { Controller, type UseFormReturn } from "react-hook-form";
import { FormSection } from "@/components";
import { SelectDropdown } from "@/components/SelectDropdown";
import { Field, Input } from "@/components/primitives";
import type { EvaluadorConfigForm } from "@/schemas/evaluador-config";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUADORES · GeneroStep
// ─────────────────────────────────────────────────────────────────────────────

interface ArcOption {
  value: string;
  label: string;
}

export interface GeneroStepProps {
  form: UseFormReturn<EvaluadorConfigForm>;
  arcOptions: ArcOption[];
}

export function GeneroStep({ form, arcOptions }: GeneroStepProps) {
  const { t } = useTranslation();
  return (
    <FormSection num="04" name={t("ev.sections.genre.name")} hint={t("ev.sections.genre.hint")}>
      <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
        <Field.Root id="ev-genre" variant="inset">
          <Field.Label>{t("ev.fields.genre")}</Field.Label>
          <Field.Control>
            <Input placeholder={t("ev.fields.genrePlaceholder")} {...form.register("genre")} />
          </Field.Control>
        </Field.Root>
        <Field.Root id="ev-arc" variant="inset">
          <Field.Label>{t("req.fields.arc")}</Field.Label>
          <Controller
            control={form.control}
            name="arc"
            render={({ field }) => (
              <SelectDropdown
                id="ev-arc"
                value={field.value}
                options={arcOptions}
                onChange={field.onChange}
                ariaLabel={t("req.fields.arc")}
              />
            )}
          />
        </Field.Root>
      </div>
    </FormSection>
  );
}
