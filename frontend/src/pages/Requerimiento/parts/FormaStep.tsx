import { useTranslation } from "react-i18next";
import { Controller, type UseFormReturn } from "react-hook-form";
import { SelectDropdown } from "@/components/SelectDropdown";
import { Field, Input } from "@/components/primitives";
import type { StoryRequestForm } from "@/schemas/story-request";
import { FormSection } from "@/components";

// ─────────────────────────────────────────────────────────────────────────────
// REQUERIMIENTO · FormaStep
// ─────────────────────────────────────────────────────────────────────────────

interface ArcOption {
  value: string;
  label: string;
}

export interface FormaStepProps {
  form: UseFormReturn<StoryRequestForm>;
  arcOptions: ArcOption[];
}

export function FormaStep({ form, arcOptions }: FormaStepProps) {
  const { t } = useTranslation();
  const mode = form.watch("mode");
  if (mode === "0") return null;
  return (
    <FormSection
      num={mode === "1" ? "03" : "04"}
      name={t("req.sections.forma.name")}
      hint={t("req.sections.forma.hint")}
    >
      <div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 [&>*]:min-w-0">
          <Field.Root id="f-genre" variant="inset">
            <Field.Label>{t("req.fields.genre")}</Field.Label>
            <Field.Control>
              <Input {...form.register("genre")} placeholder={t("req.fields.genrePlaceholder")} />
            </Field.Control>
          </Field.Root>
          <Field.Root id="f-arc" variant="inset">
            <Field.Label>{t("req.fields.arc")}</Field.Label>
            <Controller
              control={form.control}
              name="arc"
              render={({ field }) => (
                <SelectDropdown
                  id="f-arc"
                  value={field.value}
                  options={arcOptions}
                  onChange={field.onChange}
                  ariaLabel={t("req.fields.arc")}
                />
              )}
            />
          </Field.Root>
        </div>
      </div>
    </FormSection>
  );
}
