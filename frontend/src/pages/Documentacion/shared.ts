// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · shared
// ─────────────────────────────────────────────────────────────────────────────

export const DOC_SECTION_IDS = [
  "glosario",
  "modos",
  "rubrica",
  "aois",
  "arcs",
  "experimentos",
] as const;

/** Número romano 1–6 (cubre las 6 secciones). */
export const ROMANS = ["I", "II", "III", "IV", "V", "VI"] as const;

export type GlossaryItem = { term: string; strong: string; def: string };
export type ModeItem = { num: string; title: string; body: string[]; io: string; meta: string };
export type RubricItem = {
  num: string;
  name: string;
  desc: string;
  lowAnchor: string;
  highAnchor: string;
  penalty: string;
};
export type AoiGroup = { title: string; chips: [string, string][] };
export type ArcItem = { term: string; def: string };

/**
 * Geometría de presentación (no traducible) keyed por el ORDEN de los items
 * en i18n. Si se reordena el contenido, reordenar acá también.
 */

/** Pico ilustrativo del gauge por criterio (1–10), orden = `doc.rubric.items`. */
export const RUBRIC_PEAKS: readonly number[] = [8, 7, 9, 6, 8] as const;

/**
 * Curva de tensión por arco (path SVG normalizado a viewBox 0 0 150 56),
 * orden = `doc.arcs.items`: viaje del héroe, maduración, búsqueda, venganza,
 * tragedia, redención.
 */
export const ARC_PATHS: readonly string[] = [
  "M0 38 C18 36 26 30 40 32 C54 34 58 14 76 16 C92 18 96 44 112 40 C128 36 134 8 150 6",
  "M0 44 C40 44 60 38 80 28 C100 18 120 12 150 8",
  "M0 42 C30 40 50 18 80 14 C100 11 110 22 150 22",
  "M0 40 C40 40 70 36 96 34 C112 33 116 6 122 6 C130 6 134 30 150 30",
  "M0 40 C24 36 40 10 64 8 C86 6 96 22 112 30 C128 38 138 44 150 46",
  "M0 10 C20 12 34 40 60 42 C84 44 96 30 112 22 C128 14 138 10 150 8",
] as const;
