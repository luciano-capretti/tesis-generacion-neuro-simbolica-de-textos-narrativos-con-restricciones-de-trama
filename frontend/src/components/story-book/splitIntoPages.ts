/**
 * Divide el body de un cuento en páginas respetando límites de
 * párrafo. El splitter es conservador por diseño: prefiere romper
 * temprano a que el overflow:hidden de la página clipee contenido.
 *
 * - `toParagraphs`: parsea `body` preservando offsets absolutos
 *   (necesarios para mapear `marks` globales a cada párrafo).
 * - `splitIntoPages`: empaqueta párrafos secuencialmente hasta
 *   superar `PAGE_CHARS`; el siguiente párrafo abre página nueva.
 *
 * El módulo es puro — no hay dependencias de React ni del DOM —
 * para poder testearlo y reutilizarlo.
 */

// ─────────────────────────────────────────────────────────────────────────────
// STORY-BOOK · splitIntoPages
// ─────────────────────────────────────────────────────────────────────────────

export type Paragraph = {
  /** Índice 0-based del párrafo en el cuerpo original. */
  index: number;
  /** Offset absoluto de inicio en `body`. */
  absStart: number;
  /** Offset absoluto de fin (exclusive) en `body`. */
  absEnd: number;
  text: string;
};

export type PageSlice = {
  paragraphs: Paragraph[];
};

/** Capacidad máxima de caracteres por página. Bajado de 780 → 500
 *  porque a anchos chicos (book renderizando en columna o viewport
 *  mediano) la cantidad real de caracteres por linea cae fuerte y
 *  780 hacia overflow del bottom incluso a zoom 100%. Re-bajado
 *  500 → 430 con el re-skin v2: el head de página (fila mono + margen)
 *  consume ~1.3 líneas y el interlineado subió de 1.7 a 1.78. Medido
 *  empíricamente: con 500 el texto invadía ~33px la banda del folio en
 *  viewports chicos. Si la pagina queda con espacio sobrante preferimos
 *  eso (mas paginas, layout limpio) a tener texto cortado sobre el folio. */
export const PAGE_CHARS = 430;
/** Primera página con drop cap (letra capitular flotada ~3 líneas)
 *  que quita ~3 líneas de texto al principio → budget menor. */
export const PAGE_CHARS_FIRST = 290;

/**
 * Parsea el body preservando los offsets absolutos. Trata cualquier
 * secuencia `\n+` como un único separador de párrafo.
 */
export function toParagraphs(body: string): Paragraph[] {
  const out: Paragraph[] = [];
  let cursor = 0;
  let idx = 0;
  const parts = body.split(/\n+/);
  for (const p of parts) {
    while (cursor < body.length && body[cursor] === "\n") cursor += 1;
    out.push({
      index: idx++,
      absStart: cursor,
      absEnd: cursor + p.length,
      text: p,
    });
    cursor += p.length;
  }
  // Deja al menos un párrafo aunque esté vacío (body vacío es válido).
  return out.filter((p) => p.text.length > 0 || out.length === 1);
}

/** Mínimo hueco que vale la pena llenar con el head de un párrafo que
 *  no entra entero. Si al final de la página quedan menos que esto
 *  caracteres de budget, cerramos la página (evita viudas de 1 oración). */
const MIN_HEAD_CHARS = 120;

/**
 * Corta un párrafo para que su "cabeza" entre en `maxChars` sin partir
 * oraciones. Devuelve `[head, tail]` con offsets absolutos preservados.
 * Si ni la primera oración entra, devuelve `[null, p]` (no partimos a
 * mitad de oración) — el caller decidirá si cerrar la página.
 */
function splitAtSentenceBoundary(
  p: Paragraph,
  maxChars: number,
): [Paragraph | null, Paragraph | null] {
  if (p.text.length <= maxChars) return [p, null];
  const sentences = p.text.match(/[^.!?]+[.!?]+\s*|[^.!?]+$/g) ?? [p.text];
  let headLen = 0;
  for (const s of sentences) {
    if (headLen + s.length > maxChars) break;
    headLen += s.length;
  }
  if (headLen === 0) return [null, p];
  const headText = p.text.slice(0, headLen).trimEnd();
  const tailText = p.text.slice(headLen);
  if (!tailText) return [p, null];
  const head: Paragraph = {
    index: p.index,
    absStart: p.absStart,
    absEnd: p.absStart + headText.length,
    text: headText,
  };
  const tail: Paragraph = {
    index: p.index,
    absStart: p.absStart + headLen,
    absEnd: p.absEnd,
    text: tailText,
  };
  return [head, tail];
}

/**
 * Empaqueta párrafos en páginas con flujo continuo: si un párrafo no
 * entra entero en el resto de la página, intentamos colocar sus
 * primeras oraciones (cabeza) y dejar la cola para la página siguiente.
 * Esto evita páginas con una sola frase seguidas de huecos grandes.
 */
export function splitIntoPages(body: string): PageSlice[] {
  const raw = toParagraphs(body);
  const pages: PageSlice[] = [];
  let buf: Paragraph[] = [];
  let bufChars = 0;
  const budgetFor = (pageIdx: number) => (pageIdx === 0 ? PAGE_CHARS_FIRST : PAGE_CHARS);
  const flush = () => {
    if (!buf.length) return;
    pages.push({ paragraphs: buf });
    buf = [];
    bufChars = 0;
  };

  for (const original of raw) {
    let remaining: Paragraph | null = original;
    while (remaining) {
      const budget = budgetFor(pages.length);
      const free = budget - bufChars;
      // Cabe entero → lo metemos y pasamos al siguiente párrafo.
      if (remaining.text.length <= free) {
        buf.push(remaining);
        bufChars += remaining.text.length;
        remaining = null;
        break;
      }
      // Hay poco espacio libre: cerramos página y retry con página nueva.
      if (free < MIN_HEAD_CHARS) {
        flush();
        continue;
      }
      // Intentamos cortar por oración para llenar el hueco.
      const [head, tail] = splitAtSentenceBoundary(remaining, free);
      if (head && head.text.length > 0) {
        buf.push(head);
        bufChars += head.text.length;
      }
      flush();
      remaining = tail;
    }
  }
  flush();
  return pages.length ? pages : [{ paragraphs: [] }];
}

/** Convierte un número a romano (para los folios I, II, III, …). */
export function toRoman(n: number): string {
  if (n < 1) return "";
  const map: [number, string][] = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  let rem = n;
  for (const [v, s] of map) {
    while (rem >= v) {
      out += s;
      rem -= v;
    }
  }
  return out;
}

import type { StoryMark } from "@/types/story-marks";

/** Marks que caen dentro del rango del párrafo, re-indexadas a `[0, text.length]`. */
export function marksForParagraph(all: StoryMark[] | undefined, p: Paragraph): StoryMark[] {
  if (!all?.length) return [];
  return all
    .filter((m) => m.end > p.absStart && m.start < p.absEnd)
    .map((m) => ({
      ...m,
      start: Math.max(0, m.start - p.absStart),
      end: Math.min(p.text.length, m.end - p.absStart),
    }))
    .filter((m) => m.end > m.start);
}
