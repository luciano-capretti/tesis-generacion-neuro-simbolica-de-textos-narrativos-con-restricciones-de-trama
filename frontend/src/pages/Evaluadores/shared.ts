import type { CharacterTraits } from "@/components";
import type { CharacterWithAttributes, EvaluatorPreset, StoryRequest } from "@/types/api";
import type { EvaluadorCharacter, EvaluadorConfigForm } from "@/schemas/evaluador-config";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUADORES · shared
// ─────────────────────────────────────────────────────────────────────────────

export type EvMode = "3" | "4";

export const STEP_KEYS = ["modo", "plot", "characters", "genre", "aois"] as const;
export type StepKey = (typeof STEP_KEYS)[number];

/** Tope de tokens de salida alineado con cuentos de ~500 palabras (el prompt
 *  del backend ya acota longitud). */
const MAX_TOKENS_500_WORDS = 2000;

export const pad = (n: number, width: number): string =>
  String(Math.max(0, Math.trunc(n))).padStart(width, "0");

export const DEFAULT_TRAITS: CharacterTraits = {
  valentia: 3,
  carisma: 3,
  bondad: 3,
  astucia: 3,
  maldad: 3,
};

export const INITIAL_CHARS: EvaluadorCharacter[] = [
  {
    id: "1",
    name: "Aurelia",
    role: "la aprendiz de botánica",
    isProtagonist: true,
    traits: { valentia: 4, carisma: 3, bondad: 5, astucia: 4, maldad: 1 },
  },
  {
    id: "2",
    name: "Teo",
    role: "su hermano menor",
    isProtagonist: false,
    traits: { valentia: 2, carisma: 4, bondad: 4, astucia: 3, maldad: 1 },
  },
];

export const FORM_DEFAULTS: EvaluadorConfigForm = {
  mode: "3",
  model: "",
  strategy: "sequential",
  genre: "Realismo mágico",
  arc: "viaje",
  plotText: "",
  chars: INITIAL_CHARS,
  activeAoiNames: [],
};

export function presetCharsToChars(preset: EvaluatorPreset): EvaluadorCharacter[] {
  if (!preset.characters?.length) return [{ ...INITIAL_CHARS[0] }];
  return preset.characters.map((c, i) => ({
    id: `p-${i}`,
    name: c.name,
    role: c.description ?? "",
    isProtagonist: i === 0,
    traits: {
      valentia: c.attrs.valentia,
      bondad: c.attrs.bondad,
      astucia: c.attrs.astucia,
      maldad: c.attrs.maldad,
      carisma: c.attrs.carisma,
    },
  }));
}

export function linesToCharacters(lines: string[]): EvaluadorCharacter[] {
  return lines.map((line, i) => {
    const idx = line.indexOf(",");
    const name = idx >= 0 ? line.slice(0, idx).trim() : line.trim();
    const role = idx >= 0 ? line.slice(idx + 1).trim() : "";
    return {
      id: `exp-${i}-${name}`,
      name,
      role,
      isProtagonist: i === 0,
      traits: { ...DEFAULT_TRAITS },
    };
  });
}

export function traitsToAttributesPayload(
  t: CharacterTraits,
): CharacterWithAttributes["attributes"] {
  return {
    valentia: t.valentia,
    bondad: t.bondad,
    astucia: t.astucia,
    maldad: t.maldad,
    carisma: t.carisma,
  };
}

export function computeFormProgress(args: {
  mode: EvMode;
  plotText: string;
  chars: EvaluadorCharacter[];
  genre: string;
  activeAoiNames: readonly string[];
}) {
  const { mode, plotText, chars, genre, activeAoiNames } = args;
  const checks: Record<StepKey, boolean> = {
    modo: Boolean(mode),
    plot: plotText.trim().length >= 5,
    characters: mode === "4" ? chars.some((c) => c.name.trim()) : true,
    genre: genre.trim().length >= 1,
    aois: activeAoiNames.length >= 1,
  };
  let currentKey: StepKey = STEP_KEYS[0];
  for (const k of STEP_KEYS) {
    if (!checks[k]) {
      currentKey = k;
      break;
    }
    currentKey = k;
  }
  const filled = STEP_KEYS.filter((k) => checks[k]).length;
  const completionPct = Math.round((filled / STEP_KEYS.length) * 100);
  const allSectionsComplete = STEP_KEYS.every((k) => checks[k]);
  return { checks, currentKey, completionPct, allSectionsComplete };
}

export function buildEvaluatorPayload(args: {
  plot: string;
  genre: string;
  arc: string;
  chars: EvaluadorCharacter[];
  model: string;
  strategy: string;
  mode: EvMode;
  activeAoiNames: string[];
}): StoryRequest {
  const { plot, genre, arc, chars, model, strategy, mode, activeAoiNames } = args;
  const namedChars = chars.filter((c) => c.name.trim());
  const characters = namedChars.map((c) => c.name.trim());

  const payload: StoryRequest = {
    plot: plot.trim(),
    story_title: null,
    genre: genre.trim() || null,
    arc: arc.trim() || null,
    characters,
    num_candidates: 1,
    plot_schema_aois: null,
    plot_schema_strategy: null,
    generation_method: null,
    model: model.trim() || null,
    judge_model: null,
    mode,
    experiment_id: null,
    max_tokens: MAX_TOKENS_500_WORDS,
    character_descriptions: null,
    character_attributes: null,
    source: "evaluadores",
    interleaving_aois: [...activeAoiNames],
    // `strategy` llega como string del form; el wire lo estrecha a enum.
    interleaving_strategy: (strategy || null) as StoryRequest["interleaving_strategy"],
  };

  if (namedChars.length) {
    payload.character_descriptions = namedChars
      .filter((c) => c.role.trim())
      .map((c) => ({ name: c.name.trim(), description: c.role.trim() }));

    payload.character_attributes = namedChars.map((c) => ({
      name: c.name.trim(),
      attributes: traitsToAttributesPayload(c.traits),
      description: c.role.trim() || undefined,
    }));
  }

  return payload;
}
