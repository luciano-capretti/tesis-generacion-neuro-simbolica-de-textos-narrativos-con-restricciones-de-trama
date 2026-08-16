import { useTranslation } from "react-i18next";

import { Field } from "@/components/primitives";
import { SelectDropdown } from "@/components/SelectDropdown";
import { Button } from "@/components/ui/button";
import type { EvaluatorPreset } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · PresetSwitcher
// ─────────────────────────────────────────────────────────────────────────────

type Props = {
  /** Presets disponibles. Si está vacío, el componente no renderiza nada. */
  presets: EvaluatorPreset[];
  selectedId: string | null;
  onApply: (id: string) => void;
  /** Prefijo de i18n keys: e.g. "ev.fields" o "req.fields". El componente lee
   *  `{prefix}.preset`, `{prefix}.presetHint`, `{prefix}.presetPrev`,
   *  `{prefix}.presetNext`, y opcionalmente `{prefix}.presetPlaceholder`. */
  i18nPrefix: string;
  /** Si true, agrega una opción "— sin preset —" como primera entrada (el
   *  `selectedId` puede ser null/empty string). Usado en /requerimiento para
   *  marcar que el switcher es opt-in. */
  allowEmpty?: boolean;
  /** id HTML del <select> (para asociar el label). */
  selectId: string;
};

/**
 * Switcher compartido por /evaluadores y /requerimiento. Renderiza
 * ‹ + <select> + › con la lógica de modulo para navegar los presets.
 *
 * El estado vive en el padre (selectedId + onApply): este componente es
 * presentational. Asume que `onApply` pisa plot/personajes/AOIs en el form
 * — la lógica de copy vive en el caller (`presetCharsToChars` + setters).
 */
export function PresetSwitcher({
  presets,
  selectedId,
  onApply,
  i18nPrefix,
  allowEmpty = false,
  selectId,
}: Props) {
  const { t } = useTranslation();

  if (presets.length === 0) return null;

  const safeIdx = Math.max(
    0,
    presets.findIndex((p) => p.id === selectedId),
  );
  const total = presets.length;
  const singlePreset = total <= 1;

  const goRelative = (delta: number) => {
    const next = presets[(safeIdx + delta + total) % total];
    onApply(next.id);
  };

  const placeholder = t(`${i18nPrefix}.presetPlaceholder`);
  const options = [
    ...(allowEmpty ? [{ value: "", label: placeholder }] : []),
    ...presets.map((p, i) => ({ value: p.id, label: `${i + 1}/${total} — ${p.label}` })),
  ];

  return (
    <Field.Root id={selectId} className="mb-3">
      <Field.Label>{t(`${i18nPrefix}.preset`)}</Field.Label>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => goRelative(-1)}
          disabled={singlePreset}
          aria-label={t(`${i18nPrefix}.presetPrev`)}
          aria-controls={selectId}
          className="text-lg leading-none"
        >
          ‹
        </Button>
        <SelectDropdown
          id={selectId}
          value={selectedId ?? ""}
          options={options}
          onChange={onApply}
          ariaLabel={t(`${i18nPrefix}.preset`)}
          placeholder={placeholder}
          className="flex-1"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => goRelative(1)}
          disabled={singlePreset}
          aria-label={t(`${i18nPrefix}.presetNext`)}
          aria-controls={selectId}
          className="text-lg leading-none"
        >
          ›
        </Button>
      </div>
      <Field.Description>{t(`${i18nPrefix}.presetHint`)}</Field.Description>
    </Field.Root>
  );
}
