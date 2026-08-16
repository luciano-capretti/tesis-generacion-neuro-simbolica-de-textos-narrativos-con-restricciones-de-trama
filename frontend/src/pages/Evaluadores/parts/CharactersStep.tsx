import { useTranslation } from "react-i18next";
import { CharacterBlock, FormSection, type CharacterTraits } from "@/components";
import { Button } from "@/components/ui/button";
import type { EvaluadorCharacter } from "@/schemas/evaluador-config";
import type { EvMode } from "../shared";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUADORES · CharactersStep
// ─────────────────────────────────────────────────────────────────────────────

export interface CharactersStepProps {
  mode: EvMode;
  chars: EvaluadorCharacter[];
  charactersSectionHint: string;
  updateChar: (id: string, patch: Partial<EvaluadorCharacter>) => void;
  updateTrait: (id: string, trait: keyof CharacterTraits, value: number) => void;
  removeChar: (id: string) => void;
  addChar: () => void;
  toggleProtagonist: (id: string) => void;
}

export function CharactersStep({
  mode,
  chars,
  charactersSectionHint,
  updateChar,
  updateTrait,
  removeChar,
  addChar,
  toggleProtagonist,
}: CharactersStepProps) {
  const { t } = useTranslation();
  return (
    <FormSection num="03" name={t("req.sections.characters.name")} hint={charactersSectionHint}>
      <div>
        <ul className="grid list-none gap-2 p-0">
          {chars.map((c, i) => (
            <CharacterBlock
              key={c.id}
              idx={i + 1}
              name={c.name}
              role={c.role}
              isProtagonist={c.isProtagonist}
              showTraits={mode === "4"}
              traits={c.traits}
              gender={c.gender}
              onNameChange={(name) => updateChar(c.id, { name })}
              onRoleChange={(role) => updateChar(c.id, { role })}
              onTraitChange={(trait, value) => updateTrait(c.id, trait, value)}
              onGenderChange={(gender) => updateChar(c.id, { gender })}
              onRemove={() => removeChar(c.id)}
              onToggleProtagonist={() => toggleProtagonist(c.id)}
            />
          ))}
        </ul>
        <Button
          type="button"
          variant="outline"
          onClick={addChar}
          className="mt-3 h-auto w-full gap-2 border-dashed py-4 text-sm text-ink-soft shadow-none hover:border-solid hover:border-accent hover:bg-accent-fog hover:text-accent-ink"
        >
          <span aria-hidden className="font-display text-xl leading-none text-accent-ink italic">
            +
          </span>
          {t("req.addCharacter")}
        </Button>
      </div>
    </FormSection>
  );
}
