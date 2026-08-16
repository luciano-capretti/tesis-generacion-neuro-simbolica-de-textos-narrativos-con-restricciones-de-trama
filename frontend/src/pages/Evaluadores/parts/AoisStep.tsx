import { useTranslation } from "react-i18next";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { cn } from "@/lib/cn";
import { FormSection } from "@/components";
import type { AoiInfo } from "@/types/api";
import type { EvaluadorConfigForm } from "@/schemas/evaluador-config";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUADORES · AoisStep
// ─────────────────────────────────────────────────────────────────────────────

export interface AoisStepProps {
  form: UseFormReturn<EvaluadorConfigForm>;
  aoiList: AoiInfo[];
  toggleAoiName: (name: string) => void;
}

export function AoisStep({ form, aoiList, toggleAoiName }: AoisStepProps) {
  const { t } = useTranslation();
  const activeAoiNames = useWatch({ control: form.control, name: "activeAoiNames" });
  return (
    <FormSection num="05" name={t("req.sections.aois.name")} hint={t("req.sections.aois.hint")}>
      <div className="grid gap-1.5">
        <p className="flex items-baseline justify-between text-sm font-medium text-ink">
          {t("req.fields.aoisActive")}
          <span
            className={cn(
              "font-mono text-xxs tracking-widest",
              activeAoiNames.length >= 1 ? "text-accent-ink" : "text-ink-mute",
            )}
          >
            {t("req.fields.aoisSelected", { count: activeAoiNames.length })}
          </span>
        </p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-1.5 sm:grid-cols-3">
          {aoiList.map((a) => {
            const active = activeAoiNames.includes(a.name);
            return (
              <button
                key={a.id}
                type="button"
                className={cn(
                  "relative grid gap-1 border bg-surface px-4 py-3 text-left transition-colors",
                  active
                    ? "border-ink bg-bg-sunk before:absolute before:-top-px before:-bottom-px before:-left-px before:w-1 before:bg-accent before:content-['']"
                    : "border-line hover:border-ink-mute",
                )}
                aria-pressed={active}
                onClick={() => toggleAoiName(a.name)}
              >
                <span className="text-sm font-medium text-ink">{a.name}</span>
                <span
                  className={cn(
                    "font-mono text-xxs tracking-widest",
                    active ? "text-accent-ink" : "text-ink-mute",
                  )}
                >
                  {a.description ?? ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </FormSection>
  );
}
