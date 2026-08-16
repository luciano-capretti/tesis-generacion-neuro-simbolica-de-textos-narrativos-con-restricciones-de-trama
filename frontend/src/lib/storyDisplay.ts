import type { StoryMark } from "@/types/story-marks";

// ─────────────────────────────────────────────────────────────────────────────
// LIB · display de cuento
// ─────────────────────────────────────────────────────────────────────────────

/** Quita `\r\n`, `\n` o `\r` iniciales; devuelve resto y cantidad de caracteres consumidos. */
export function consumeLeadingNewlines(s: string): [string, number] {
  let i = 0;
  while (i < s.length) {
    if (s.slice(i, i + 2) === "\r\n") {
      i += 2;
      continue;
    }
    if (s[i] === "\n" || s[i] === "\r") {
      i += 1;
      continue;
    }
    break;
  }
  return [s.slice(i), i];
}

/** Quita líneas iniciales tipo `**Título: …**` o `Título: …`. */
function stripLeadingTituloMetaLines(s: string): [string, number] {
  let removed = 0;
  let rest = s;
  while (rest.length > 0) {
    const nl = rest.search(/\r?\n/);
    const line = (nl === -1 ? rest : rest.slice(0, nl)).trim();
    if (!line) {
      const cut = nl === -1 ? rest.length : nl;
      const [r, n] = consumeLeadingNewlines(rest.slice(cut));
      removed += cut + n;
      rest = r;
      continue;
    }
    const unBold = line.replace(/^\*+\s*|\s*\*+$/g, "").trim();
    if (/^título\s*:/i.test(unBold)) {
      const cut = nl === -1 ? rest.length : nl;
      const [r, n] = consumeLeadingNewlines(rest.slice(cut));
      removed += cut + n;
      rest = r;
      continue;
    }
    break;
  }
  return [rest, removed];
}

/**
 * Cuerpo para mostrar sin repetir título: líneas "Título:", `# título`, o primera línea = título del libro.
 * `removed` recorta offsets de marcas respecto del texto completo (Mis generaciones).
 */
export function previewPlainFromDraft(
  raw: string,
  bookTitle: string,
): { body: string; removed: number } {
  let rest = raw;
  let removed = 0;

  const [rTit, nTit] = stripLeadingTituloMetaLines(rest);
  rest = rTit;
  removed += nTit;

  const md = rest.match(/^\s*#\s+[^\n\r]*/);
  if (md) {
    const cut = md[0].length;
    const [r, n] = consumeLeadingNewlines(rest.slice(cut));
    rest = r;
    removed += cut + n;
  }

  const title = bookTitle.trim();
  if (title) {
    const firstNl = rest.search(/\r?\n/);
    const firstLine = (firstNl === -1 ? rest : rest.slice(0, firstNl)).trim();
    if (firstLine === title) {
      const cut = firstNl === -1 ? rest.length : firstNl;
      const [r, n] = consumeLeadingNewlines(rest.slice(cut));
      rest = r;
      removed += cut + n;
    }
  }

  const [body, extra] = consumeLeadingNewlines(rest);
  removed += extra;
  return { body, removed };
}

export function shiftMarksForPreview(
  marks: StoryMark[] | undefined,
  removed: number,
  bodyLen: number,
): StoryMark[] {
  if (!marks?.length) return [];
  return marks
    .map((m) => ({
      ...m,
      start: m.start - removed,
      end: m.end - removed,
    }))
    .map((m) => ({
      ...m,
      start: Math.max(0, m.start),
      end: Math.min(bodyLen, m.end),
    }))
    .filter((m) => m.end > m.start);
}

/** Primera línea `**Título: …**` / `Título: …` → texto del título; si no aplica, null. */
export function extractInlineTitleFromDraft(raw: string): string | null {
  const nl = raw.search(/\r?\n/);
  const first = (nl === -1 ? raw : raw.slice(0, nl)).trim();
  if (!first) return null;
  const unBold = first.replace(/^\*+\s*|\s*\*+$/g, "").trim();
  const m = unBold.match(/^título\s*:\s*(.+)$/i);
  return m ? m[1].trim() : null;
}

/** Recompone el borrador con una línea inicial `**Título: …**` (asteriscos del título se omiten). */
export function recomposeStoryWithTitleLine(bodyWithoutLead: string, title: string): string {
  const b = bodyWithoutLead.replace(/^\n+/, "");
  const t = title.trim().replace(/\*/g, "").trim();
  if (!t) return b;
  return `**Título: ${t}**\n\n${b}`;
}

/**
 * Ajusta marcas cuando cambia la longitud del prefijo (p. ej. línea de título).
 * `oldLead` / `newLead` = resultado de `previewPlainFromDraft(...).removed` antes y después.
 */
export function remapMarksAfterLeadChange(
  marks: StoryMark[] | undefined,
  oldLead: number,
  newLead: number,
): StoryMark[] {
  if (!marks?.length) return [];
  const d = newLead - oldLead;
  return marks
    .filter((m) => m.end > oldLead)
    .map((m) => {
      if (m.start >= oldLead) {
        return { ...m, start: m.start + d, end: m.end + d };
      }
      return { ...m, start: newLead, end: newLead + (m.end - oldLead) };
    })
    .filter((m) => m.end > m.start);
}

/**
 * Deriva un título legible del primer línea del cuento: quita `#` de
 * markdown, envoltura `**...**`, prefijo `Título:` y corta a 80 chars.
 * Si no queda texto usable, devuelve `fallback`.
 */
export function titleFromStory(story: string, fallback: string): string {
  const first = story.trim().split(/\n/)[0] ?? "";
  let t = first.replace(/^#\s*/, "").trim();
  t = t.replace(/^\*+\s*|\s*\*+$/g, "").trim();
  const tituloM = t.match(/^título\s*:\s*(.+)$/i);
  if (tituloM) t = tituloM[1].trim();
  return t.slice(0, 80) || fallback;
}

/**
 * Parte un título para el header de Evaluación: las últimas `n` palabras van a
 * `tail` (se renderizan resaltadas en italic accent) y el resto a `head`. Es
 * decorativo / best-effort, no semántico. Con ≤ `n` palabras, todo el título va
 * en `tail`.
 */
export function splitTitleHighlight(title: string, n = 2): { head: string; tail: string } {
  const trimmed = title.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length <= n) return { head: "", tail: trimmed };
  return {
    head: words.slice(0, words.length - n).join(" "),
    tail: words.slice(words.length - n).join(" "),
  };
}
