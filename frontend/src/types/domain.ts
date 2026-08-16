/**
 * Tipos de dominio NO derivables del backend (estado UI, enums internos,
 * shapes derivados). Lo que viene del backend va en api.ts (re-export del
 * codegen).
 *
 * En la práctica casi todo terminó en módulos dedicados (`StoryMark` en
 * story-marks.ts, `StoryMarkColor` + el array en note-colors.ts, los Character
 * en schemas/*), así que acá sólo queda el alias `ID`.
 */

// ─────────────────────────────────────────────────────────────────────────────
// TYPES · dominio (FE-only)
// ─────────────────────────────────────────────────────────────────────────────

export type ID = string;
