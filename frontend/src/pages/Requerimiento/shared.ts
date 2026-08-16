import type { CharacterTraits } from "@/components";
import type {
  CharacterGender,
  CharacterWithAttributes,
  EvaluatorPreset,
  ExperimentItem,
  StoryRequest,
} from "@/types/api";
import { isComparisonMode, modeHasGenMethod } from "@/lib/storyModes";

// ── Types ────────────────────────────────────────────────────────────────────
export interface Character {
  id: string;
  name: string;
  role: string;
  isProtagonist: boolean;
  traits: CharacterTraits;
  gender?: CharacterGender;
}

export const STEP_KEYS = ["config", "plot", "characters", "forma", "aois"] as const;
export type StepKey = (typeof STEP_KEYS)[number];

// ── Constants ────────────────────────────────────────────────────────────────
export const DEFAULT_TRAITS: CharacterTraits = {
  valentia: 3,
  carisma: 3,
  bondad: 3,
  astucia: 3,
  maldad: 3,
};

export const INITIAL_CHARS: Character[] = [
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

// ── Pure helpers (no React) ──────────────────────────────────────────────────
export function presetCharsToChars(preset: EvaluatorPreset): Character[] {
  if (!preset.characters?.length) return [{ ...INITIAL_CHARS[0], id: "1" }];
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

export function linesToCharacters(lines: string[]): Character[] {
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
  mode: string;
  generationMethod: string;
  plotText: string;
  chars: Character[];
  genre: string;
  activeAoiNames: readonly string[];
  stepKeys: readonly StepKey[];
}) {
  const { mode, generationMethod, plotText, chars, genre, activeAoiNames, stepKeys } = args;
  const checks: Record<StepKey, boolean> = {
    config: Boolean(mode) && (!modeHasGenMethod(mode) || Boolean(generationMethod)),
    plot: plotText.trim().length >= 5,
    characters: mode === "4" ? chars.some((c) => c.name.trim()) : true,
    forma: mode === "0" ? true : genre.trim().length >= 1,
    aois: isComparisonMode(mode) ? activeAoiNames.length >= 1 : true,
  };
  const order = stepKeys.length ? [...stepKeys] : [...STEP_KEYS];
  let currentKey: StepKey = order[0] ?? "config";
  for (const k of order) {
    if (!checks[k]) {
      currentKey = k;
      break;
    }
    currentKey = k;
  }
  const filled = order.filter((k) => checks[k]).length;
  const completionPct = order.length ? Math.round((filled / order.length) * 100) : 0;
  const allSectionsComplete = order.every((k) => checks[k]);
  return { checks, currentKey, completionPct, allSectionsComplete };
}

export const pad = (n: number, width: number): string =>
  String(Math.max(0, Math.trunc(n))).padStart(width, "0");

export function buildStoryPayload(args: {
  plot: string;
  storyTitle: string;
  genre: string;
  arc: string;
  chars: Character[];
  mode: string;
  model: string;
  judgeModel: string;
  generationMethod: string;
  activeAoiNames: string[];
  strategy: string;
  temperature: number;
  experiment: ExperimentItem | null;
}): StoryRequest {
  const {
    plot,
    storyTitle,
    genre,
    arc,
    chars,
    mode,
    model,
    judgeModel,
    generationMethod,
    activeAoiNames,
    strategy,
    temperature,
    experiment,
  } = args;

  const isMode0 = mode === "0";
  const isPlotSchemaMode = mode === "1" || mode === "2";
  const isComparison = isComparisonMode(mode);
  const namedChars = chars.filter((c) => c.name.trim());
  const characters = isMode0 || mode === "1" ? [] : namedChars.map((c) => c.name.trim());

  // mode / generation_method / plot_schema_strategy vienen como `string` del
  // form (el zod los deja sueltos a propósito); el wire los estrecha a enums.
  // La UI solo ofrece opciones válidas y el BE valida, así que casteamos al
  // tipo generado en el boundary.
  const payload: StoryRequest = {
    plot: plot.trim(),
    story_title: storyTitle.trim() || null,
    genre: isMode0 ? null : genre.trim() || null,
    arc: isMode0 ? null : arc.trim() || null,
    characters,
    num_candidates: 1,
    // Plot-schema fields solo para mode 1/2 (BE validator XOR rechaza si los
    // mandamos en mode 0/3/4). Idem interleaving_* solo para mode 3/4.
    plot_schema_aois: isPlotSchemaMode ? [...activeAoiNames] : null,
    plot_schema_strategy: (isPlotSchemaMode
      ? (experiment?.plot_schema_strategy ?? strategy)
      : null) as StoryRequest["plot_schema_strategy"],
    generation_method: (modeHasGenMethod(mode)
      ? generationMethod || null
      : null) as StoryRequest["generation_method"],
    model: model.trim() || null,
    judge_model: judgeModel.trim() || null,
    mode: (mode || null) as StoryRequest["mode"],
    experiment_id: experiment?.id ?? null,
    // max_tokens lo decide el backend (resolve_max_tokens = 8000 por defecto)
    // para garantizar que el cuento nunca se trunque. Decisión 2026-05-15.
    max_tokens: null,
    temperature,
    character_descriptions: null,
    character_attributes: null,
    source: "requerimiento",
  };

  if (isComparison) {
    payload.interleaving_aois = [...activeAoiNames];
  }

  if (!isMode0 && mode !== "1") {
    payload.character_descriptions = namedChars
      .filter((c) => c.role.trim())
      .map((c) => ({ name: c.name.trim(), description: c.role.trim(), gender: c.gender }));

    payload.character_attributes = namedChars.map((c) => ({
      name: c.name.trim(),
      attributes: traitsToAttributesPayload(c.traits),
      description: c.role.trim() || undefined,
      gender: c.gender,
    }));
  }

  if (mode === "4") {
    const attrs: CharacterWithAttributes[] = namedChars.map((c) => ({
      name: c.name.trim(),
      attributes: traitsToAttributesPayload(c.traits),
      description: c.role.trim() || undefined,
      gender: c.gender,
    }));
    payload.character_attributes = attrs;
  }

  return payload;
}
