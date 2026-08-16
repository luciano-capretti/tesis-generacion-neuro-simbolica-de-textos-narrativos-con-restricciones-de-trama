import {
  RUBRIC_KEYS,
  type PublicCharacterIn,
  type PublicPresetOut,
  type RubricScores,
  type ScoreState,
} from "@/types/evaluator";
import { EVAL_COUNT_STORAGE_KEY } from "./constants";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATOR · Helpers
// ─────────────────────────────────────────────────────────────────────────────

export function emptyScores(): ScoreState {
  return RUBRIC_KEYS.reduce(
    (acc, k) => {
      acc[k] = null;
      return acc;
    },
    {} as ScoreState,
  );
}

export function isComplete(scores: ScoreState): scores is RubricScores {
  return RUBRIC_KEYS.every((k) => typeof scores[k] === "number");
}

export function presetToOverrides(preset: PublicPresetOut): PublicCharacterIn[] {
  if (!preset.characters) return [];
  return preset.characters.map((c) => ({
    name: c.name,
    description: c.description ?? "",
    gender: c.gender,
    attrs: { ...c.attrs },
  }));
}

// Numero romano simple (1..50 alcanza para los 10 presets y los <=10 personajes
// por ficha; mas alla devuelve el numero arabigo para no quedar mudo).
const ROMAN_LITERALS: Array<[number, string]> = [
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

export function toRoman(n: number): string {
  if (n <= 0) return String(n);
  let rest = n;
  let out = "";
  for (const [v, sym] of ROMAN_LITERALS) {
    while (rest >= v) {
      out += sym;
      rest -= v;
    }
  }
  return out;
}

export function readStoredCount(): number {
  if (typeof window === "undefined") return 0;
  const raw = window.localStorage.getItem(EVAL_COUNT_STORAGE_KEY);
  if (!raw) return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

export function writeStoredCount(n: number) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(EVAL_COUNT_STORAGE_KEY, String(n));
}
