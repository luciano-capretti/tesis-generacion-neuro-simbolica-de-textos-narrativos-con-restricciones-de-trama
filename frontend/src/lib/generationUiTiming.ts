/**
 * Constantes compartidas para la barra de progreso simulada y el cierre diferido post-IA.
 * Mantener alineados: la barra debe alcanzar ~100% antes de que expire `POST_SUCCESS_HOLD_MS`.
 */

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS · timing de UI de generación
// ─────────────────────────────────────────────────────────────────────────────

/** Espera tras respuesta OK antes de navegar o quitar overlay (Requerimiento, Evaluadores, refinamiento). */
export const GENERATION_UI_POST_SUCCESS_HOLD_MS = 640;

/**
 * Tras cortar la petición (`active` false), cuánto se muestra el 100% antes de ocultar la barra.
 * Debe ser ≤ `GENERATION_UI_POST_SUCCESS_HOLD_MS` para que el relleno completo sea visible antes del salto de UI.
 */
export const GENERATION_PROGRESS_BAR_RESET_MS = 560;
