/**
 * Modos que disparan la comparación interna de las 5 estrategias de
 * interleaving (modos 3 y 4). El backend genera 5 candidatos en paralelo y
 * el juez elige al ganador, así que el front no muestra selector individual
 * de estrategia y el campo `interleaving_strategy` se ignora.
 */

// ─────────────────────────────────────────────────────────────────────────────
// LIB · modos de cuento
// ─────────────────────────────────────────────────────────────────────────────

export const COMPARISON_MODES = new Set(["3", "4"] as const);

/**
 * Modos que aceptan `generation_method` (`aoi_directo` | `gramatica`): solo los que
 * disparan comparación. El modo 2 dejó de usarlo al pasar a planificación con LLM.
 */
export const MODES_WITH_GEN_METHOD = new Set(["3", "4"] as const);

export function isComparisonMode(mode: string): boolean {
  return COMPARISON_MODES.has(mode as "3" | "4");
}

export function modeHasGenMethod(mode: string): boolean {
  return MODES_WITH_GEN_METHOD.has(mode as "3" | "4");
}
