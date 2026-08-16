// Tipos del flow del evaluator público (`/`).
//
// Tipos de API: generados desde el OpenAPI del backend (`@/types/api`).
// Las constantes/derivados runtime de la rúbrica y la encuesta viven acá (lugar
// canónico): las consumen tanto el evaluator público como las pantallas
// autenticadas (Evaluacion) y el admin.

// ─────────────────────────────────────────────────────────────────────────────
// TYPES · evaluator
// ─────────────────────────────────────────────────────────────────────────────

export type {
  EvaluatorTimingIn,
  PairType,
  PublicCharacterIn,
  PublicNextPresetResponse,
  PublicPairCreate,
  PublicPairDebug,
  PublicPairEvalIn,
  PublicPairOut,
  PublicPairSideDebug,
  PublicPresetOut,
  PublicPresetsResponse,
  RubricScores,
} from "@/types/api";

import type { PairType, RubricScores } from "@/types/api";

// Las 5 dimensiones de la rúbrica humana/LaaJ. El array es la fuente (el orden
// importa para la UI); `satisfies keyof RubricScores` lo ancla al contrato
// generado: si la rúbrica cambia en el wire (ya pasó una vez, 3→5), tsc avisa acá.
export const RUBRIC_KEYS = [
  "sensicality",
  "novelty",
  "pragmaticality",
  "desarrollo_personajes",
  "cierre_resolucion",
] as const satisfies readonly (keyof RubricScores)[];
export type RubricKey = (typeof RUBRIC_KEYS)[number];

// Encuesta post-evaluación: 3 cajas de texto libre. Las keys son estables y
// semánticas (`liked`/`disliked`/`comments`); el texto vive en i18n.
export const SURVEY_KEYS = ["liked", "disliked", "comments"] as const;
export type SurveyKey = (typeof SURVEY_KEYS)[number];
export type SurveyAnswers = Record<SurveyKey, string>;

// State machine del flow del evaluator (consumido por useEvaluatorFlow).
// `submitted` queda como nombre histórico — el copy lo etiqueta como "Thanks".
// `survey` es la pantalla de encuesta intermedia: scores ya enviados, falta el
// guardado (opcional) de la encuesta antes del agradecimiento.
export type Phase = "idle" | "generating" | "evaluating" | "submitting" | "survey" | "submitted";

// pair_type (0v3 | 0v4 | 3v4): alias del enum generado (PairType). Dev-only en el
// override; en prod IS_DEV=false y el runtime lo sortea.
export type PublicPairType = PairType;
export type PairTypeChoice = "auto" | PublicPairType;

// Scoring por rúbrica: `null` mientras el evaluador no clickeó nada en la
// dimensión; cuando todos los keys son `number`, narrow a `RubricScores`
// via `isComplete()`.
export type ScoreState = Record<RubricKey, number | null>;
