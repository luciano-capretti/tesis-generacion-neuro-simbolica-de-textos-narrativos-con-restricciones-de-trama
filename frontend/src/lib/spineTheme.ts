/**
 * Palette determinística para lomos de libros en la estantería.
 *
 * Idealmente el tema saldría de un `genre` del backend. Mientras no exista
 * ese campo, derivamos la paleta de un hash estable de `id (+ mode)` para
 * que cada cuento mantenga siempre el mismo color y las ocho paletas se
 * repartan parejo entre las generaciones visibles.
 */

// ─────────────────────────────────────────────────────────────────────────────
// LIB · tema de lomos (estantería)
// ─────────────────────────────────────────────────────────────────────────────

export type SpineTheme = {
  /** Color base del lomo (OKLCH). */
  bg: string;
  /** Color de título y orlas grabadas en "foil". */
  foil: string;
  /** Hairlines / marcos horizontales. */
  rule: string;
  /** Banda gruesa al pie del lomo. */
  band: string;
};

const PALETTES: SpineTheme[] = [
  // 0 fantasía — plum / gold
  {
    bg: "oklch(0.32 0.080 320)",
    foil: "oklch(0.84 0.110 85)",
    rule: "oklch(0.84 0.100 85 / 0.55)",
    band: "oklch(0.22 0.055 320)",
  },
  // 1 policial — navy / carmín
  {
    bg: "oklch(0.24 0.060 260)",
    foil: "oklch(0.76 0.150 25)",
    rule: "oklch(0.78 0.120 25 / 0.55)",
    band: "oklch(0.16 0.040 260)",
  },
  // 2 realismo — tierra / crema
  {
    bg: "oklch(0.38 0.060 55)",
    foil: "oklch(0.93 0.040 80)",
    rule: "oklch(0.90 0.040 80 / 0.55)",
    band: "oklch(0.28 0.045 55)",
  },
  // 3 sci-fi — slate / cyan
  {
    bg: "oklch(0.28 0.035 220)",
    foil: "oklch(0.84 0.110 195)",
    rule: "oklch(0.85 0.100 195 / 0.55)",
    band: "oklch(0.20 0.025 220)",
  },
  // 4 romántico — rosa / oro
  {
    bg: "oklch(0.40 0.090 10)",
    foil: "oklch(0.90 0.085 85)",
    rule: "oklch(0.86 0.075 85 / 0.55)",
    band: "oklch(0.30 0.070 10)",
  },
  // 5 histórico — sepia / oro
  {
    bg: "oklch(0.35 0.055 70)",
    foil: "oklch(0.87 0.110 85)",
    rule: "oklch(0.84 0.100 85 / 0.55)",
    band: "oklch(0.25 0.045 70)",
  },
  // 6 terror — charcoal / rojo
  {
    bg: "oklch(0.18 0.015 30)",
    foil: "oklch(0.70 0.170 25)",
    rule: "oklch(0.72 0.140 25 / 0.55)",
    band: "oklch(0.12 0.012 30)",
  },
  // 7 default — terracota / papel
  {
    bg: "oklch(0.48 0.115 45)",
    foil: "oklch(0.95 0.020 85)",
    rule: "oklch(0.92 0.020 85 / 0.55)",
    band: "oklch(0.36 0.095 45)",
  },
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function spineTheme(key: string, mode?: string | null): SpineTheme {
  const seed = hash(`${mode ?? ""}::${key}`);
  return PALETTES[seed % PALETTES.length];
}

/** Altura variable del lomo, derivada del largo del preview (proxy de word_count). */
export function spineHeight(preview: string | undefined | null, min = 220, max = 320): number {
  const len = (preview ?? "").length;
  const t = Math.min(1, len / 900);
  return Math.round(min + (max - min) * t);
}

export type SpinePattern = "plain" | "dots" | "lines" | "waves";

/**
 * Patrón decorativo opcional del lomo (punteado / líneas diagonales /
 * ondas). Determinístico por id para que un mismo cuento mantenga la
 * misma textura; plain es el más común (peso 5) y los tres patrones
 * aparecen con peso 1 cada uno → ~37% de los lomos tienen patrón.
 */
export function spinePattern(key: string): SpinePattern {
  let h = 5381;
  for (let i = 0; i < key.length; i++) h = (h * 33) ^ key.charCodeAt(i);
  const bucket = (h >>> 0) % 8;
  if (bucket === 0) return "dots";
  if (bucket === 1) return "lines";
  if (bucket === 2) return "waves";
  return "plain";
}
