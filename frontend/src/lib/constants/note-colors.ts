import type { StoryMarkColor } from "@/types/story-marks";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS · colores de notas
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Colores disponibles para marcas/notas sobre cuentos. Compartido entre
 * `pages/Evaluacion.tsx` (scoring propio) y `pages/MisGeneraciones.tsx`
 * (edición + visor con marcas). El tipo canónico `StoryMarkColor` vive en
 * `@/types/story-marks`; este array es el orden visual fijo para el picker y
 * el fallback de validación.
 */
export const NOTE_COLORS: readonly StoryMarkColor[] = [
  "yellow",
  "mint",
  "rose",
  "lavender",
  "peach",
] as const;
