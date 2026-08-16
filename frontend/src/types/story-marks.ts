// Tipos del overlay de anotaciones del lector (resaltados + notas). Son estado
// puramente del cliente: se persisten en el blob `body_aux_json` de la
// generación/documento, no tienen schema OpenAPI propio.

// ─────────────────────────────────────────────────────────────────────────────
// TYPES · story marks
// ─────────────────────────────────────────────────────────────────────────────

export type StoryMarkColor = "yellow" | "mint" | "rose" | "lavender" | "peach";

export interface StoryMark {
  id: string;
  start: number;
  end: number;
  /** Solo resaltado; datos viejos con "underline" se normalizan a highlight. */
  kind: "highlight";
  /** Nota del lector asociada a este resaltado. */
  note?: string;
  /** Color del post-it que muestra esta marca. Default = "yellow". */
  color?: StoryMarkColor;
}

export interface StoryBodyAux {
  marks?: StoryMark[];
  notes?: string;
}
