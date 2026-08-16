import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import type { CharacterGender } from "@/types/api";
import { GenderToggle } from "./GenderToggle";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · CharacterBlock
// ─────────────────────────────────────────────────────────────────────────────

export interface CharacterTraits {
  valentia: number;
  carisma: number;
  bondad: number;
  astucia: number;
  maldad: number;
}

const TRAIT_ORDER: Array<keyof CharacterTraits> = [
  "valentia",
  "carisma",
  "bondad",
  "astucia",
  "maldad",
];

interface CharacterBlockProps {
  idx: number;
  name: string;
  role?: string;
  isProtagonist?: boolean;
  placeholder?: string;
  /** Si es false, no se muestran las barras de rasgos (modos 0–3). */
  showTraits?: boolean;
  traits: CharacterTraits;
  gender?: CharacterGender;
  onNameChange?: (name: string) => void;
  onRoleChange?: (role: string) => void;
  onTraitChange?: (trait: keyof CharacterTraits, value: number) => void;
  onGenderChange?: (gender: CharacterGender) => void;
  onRemove?: () => void;
  onToggleProtagonist?: () => void;
}

function AttrBar({
  value,
  max = 5,
  onChange,
  label,
}: {
  value: number;
  max?: number;
  onChange?: (v: number) => void;
  label: string;
}) {
  return (
    <div className="flex h-2.5 cursor-pointer gap-0.5" aria-label={label}>
      {Array.from({ length: max }, (_, i) => {
        const filled = i < value;
        const isPeak = i === value - 1 && filled;
        return (
          <button
            key={i}
            type="button"
            className={cn(
              "h-full flex-1 rounded-xs transition-colors",
              filled ? (isPeak ? "bg-accent" : "bg-ink") : "bg-line hover:bg-ink-mute",
            )}
            onClick={() => onChange?.(i + 1)}
            aria-label={`${label}: ${i + 1}`}
          />
        );
      })}
    </div>
  );
}

export function CharacterBlock({
  idx,
  name,
  role = "",
  isProtagonist = false,
  placeholder,
  showTraits = true,
  traits,
  gender,
  onNameChange,
  onRoleChange,
  onTraitChange,
  onGenderChange,
  onRemove,
  onToggleProtagonist,
}: CharacterBlockProps) {
  const { t } = useTranslation();
  const namePh = placeholder ?? t("character.placeholderName");
  const traitLabel = (key: keyof CharacterTraits) => t(`character.traits.${key}`);

  return (
    <li
      className={cn(
        "group relative rounded-md border bg-surface transition-colors",
        isProtagonist ? "border-accent" : "border-line hover:border-ink-mute",
      )}
      data-protagonist={isProtagonist ? "true" : undefined}
    >
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-dashed border-line pr-4">
        <span
          className="flex h-full min-h-11 cursor-grab items-center justify-center border-r border-line px-3 font-mono text-sm tracking-[-2px] text-ink-faint transition-colors group-hover:text-ink-soft"
          title={t("character.reorderTitle")}
          aria-hidden
        >
          ⋮⋮
        </span>
        <div className="grid min-w-0 gap-0.5 py-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              className="w-full min-w-0 border-0 border-b border-dashed border-line-strong bg-transparent p-0 font-display text-xl leading-tight tracking-tight text-ink transition-colors placeholder:text-ink-faint placeholder:italic group-hover:border-accent focus-visible:rounded-xs focus-visible:border-solid focus-visible:border-accent focus-visible:text-accent-ink focus-visible:outline-none"
              value={name}
              placeholder={namePh}
              aria-label={t("character.placeholderName")}
              onChange={(e) => onNameChange?.(e.target.value)}
            />
            <span
              aria-hidden
              className="pointer-events-none font-mono text-xxs text-ink-faint opacity-0 transition-opacity group-hover:opacity-100"
            >
              ✎
            </span>
          </div>
          <input
            type="text"
            className="w-full border-0 bg-transparent p-0 font-mono text-xxs tracking-caps text-ink-mute uppercase placeholder:text-ink-faint placeholder:normal-case placeholder:tracking-wider focus-visible:rounded-xs focus-visible:text-accent-ink focus-visible:outline-none"
            value={role}
            placeholder={t("character.placeholderRole")}
            aria-label={t("character.placeholderRole")}
            onChange={(e) => onRoleChange?.(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2 py-3">
          {onGenderChange ? (
            <GenderToggle value={gender} onChange={onGenderChange} className="self-center" />
          ) : null}

          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "cursor-pointer px-2 py-1 text-lg leading-none transition-colors",
                    isProtagonist ? "text-accent" : "text-ink-faint hover:text-ink-soft",
                  )}
                  aria-pressed={isProtagonist}
                  aria-label={
                    isProtagonist ? t("character.protagonist") : t("character.markProtagonist")
                  }
                  onClick={onToggleProtagonist}
                >
                  ★
                </button>
              </TooltipTrigger>
              <TooltipContent
                side="top"
                align="center"
                sideOffset={6}
                className="max-w-55 rounded-md border border-line bg-card px-3 py-2 text-xxs leading-snug text-ink shadow-[0_2px_8px_oklch(0_0_0_/0.06),0_12px_32px_oklch(0.22_0.02_75_/0.12)]"
              >
                {isProtagonist ? t("character.protagonist") : t("character.markProtagonist")}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <button
            type="button"
            className="cursor-pointer px-2 py-1 font-mono text-xxs tracking-caps text-ink-mute uppercase transition-colors hover:text-danger"
            onClick={onRemove}
          >
            {t("character.remove")}
          </button>
        </div>
      </div>

      {showTraits ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] md:grid-cols-5">
          {TRAIT_ORDER.map((traitKey) => (
            <div
              key={traitKey}
              className="grid gap-1.5 border-line-soft px-4 py-3 max-md:border-b md:border-r md:last:border-r-0"
            >
              <span className="flex items-baseline justify-between font-mono text-xxs tracking-caps text-ink-mute uppercase">
                {traitLabel(traitKey)}
                <strong className="font-display text-sm tracking-tight text-ink italic">
                  {traits[traitKey]}
                </strong>
              </span>
              <AttrBar
                value={traits[traitKey]}
                max={5}
                onChange={(v) => onTraitChange?.(traitKey, v)}
                label={t("character.traitBarLabel", {
                  trait: traitLabel(traitKey),
                  who: name.trim() || String(idx),
                })}
              />
            </div>
          ))}
        </div>
      ) : null}
    </li>
  );
}
