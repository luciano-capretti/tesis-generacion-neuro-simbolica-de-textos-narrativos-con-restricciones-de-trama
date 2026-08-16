import { useTranslation } from "react-i18next";
import { ToggleGroup, ToggleGroupItem } from "./ui/toggle-group";
import { cn } from "../lib/cn";
import type { CharacterGender } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · GenderToggle
// ─────────────────────────────────────────────────────────────────────────────

// Segmented monocromo: celda activa rellena con el accent + texto papel; el
// resto en ink-mute sobre la superficie. Sin paleta de género (azul/rosa).
const itemBase =
  "h-7 rounded-full px-3 text-xs font-medium leading-none text-ink-mute transition-colors hover:bg-transparent hover:text-ink data-[state=on]:bg-accent data-[state=on]:text-bg";

export function GenderToggle({
  value,
  onChange,
  className,
}: {
  value?: CharacterGender;
  onChange: (gender: CharacterGender) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <ToggleGroup
      type="single"
      // `""` cuando está deseleccionado: ningún item queda en data-state=on.
      value={value ?? ""}
      onValueChange={(next) => {
        if (next) onChange(next as CharacterGender);
      }}
      aria-label={t("character.genderLabel")}
      className={cn(
        "inline-flex w-fit items-center gap-0.5 rounded-full border border-line bg-surface p-0.5",
        className,
      )}
    >
      <ToggleGroupItem value="m" className={itemBase}>
        {t("character.gender.m")}
      </ToggleGroupItem>
      <ToggleGroupItem value="f" className={itemBase}>
        {t("character.gender.f")}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
