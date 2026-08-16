import type { PairTypeChoice } from "@/types/evaluator";

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATOR · Constantes
// ─────────────────────────────────────────────────────────────────────────────

// Dev-only: el modo debug del evaluator-public se activa exclusivamente con
// la env var de build `VITE_EVALUATOR_DEV` (truthy = "1" | "true" | "yes" | "on").
// Para sacarlo en prod: quitar la var del .env y rebuildear. No usamos
// `import.meta.env.DEV` ni query params como fallback para que el control
// quede en el build y no se pueda activar curioseando URLs en un deploy real.
function isTruthyEnv(value: unknown): boolean {
  if (typeof value !== "string") return Boolean(value);
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

export const IS_DEV = isTruthyEnv(import.meta.env.VITE_EVALUATOR_DEV);

export const SESSION_GOAL = 3;
export const EVAL_COUNT_STORAGE_KEY = "tesis-evaluator-session-count";

export const PAIR_TYPE_CHOICES: { value: PairTypeChoice; label: string }[] = [
  { value: "auto", label: "auto (aleatorio)" },
  { value: "0v3", label: "0v3" },
  { value: "0v4", label: "0v4" },
  { value: "3v4", label: "3v4" },
];
