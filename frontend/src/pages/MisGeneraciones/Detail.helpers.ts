import { NOTE_COLORS } from "@/lib/constants/note-colors";
import type { StoryBodyAux, StoryMark, StoryMarkColor } from "@/types/story-marks";
import type { LastStoryRequest } from "@/schemas/last-story-request";

// ─────────────────────────────────────────────────────────────────────────────
// MIS GENERACIONES · Detail helpers
// ─────────────────────────────────────────────────────────────────────────────

export const CRITERIA_KEYS = [
  "sensicality",
  "novelty",
  "pragmaticality",
  "desarrollo_personajes",
  "cierre_resolucion",
] as const;

export type RefineState = null | {
  mode: "preview";
  start: number;
  end: number;
  removed: string;
  proposed: string;
  instructions: string;
  suggestionId: string;
};

export type DraftSnapshot = {
  draftText: string;
  titleDraft: string;
  auxJson: string;
  scoresJson: string;
};

export type UnsavedIntent = null | { kind: "regenerate" };

export type StoryView = "edit" | "preview" | "book" | "history";

export function buildAuxJson(aux: StoryBodyAux): string {
  return JSON.stringify({ marks: aux.marks ?? [], notes: aux.notes ?? "" });
}

/** Detecta qué categorías (notas generales, subrayados con/sin nota) cambiaron
 *  entre el baseline serializado y el estado actual, para disparar toasts específicos. */
export function diffAuxVsBaseline(
  baselineJson: string | null,
  current: StoryBodyAux,
): { notesChanged: boolean; marksWithNoteChanged: boolean; marksWithoutNoteChanged: boolean } {
  const prev: StoryBodyAux =
    baselineJson != null ? normalizeAux(JSON.parse(baselineJson)) : { marks: [], notes: "" };
  const notesChanged = (prev.notes ?? "").trim() !== (current.notes ?? "").trim();

  const prevById = new Map((prev.marks ?? []).map((m) => [m.id, m] as const));
  const curById = new Map((current.marks ?? []).map((m) => [m.id, m] as const));
  let marksWithNoteChanged = false;
  let marksWithoutNoteChanged = false;

  const markHasNote = (m: StoryMark | undefined) => Boolean((m?.note ?? "").trim());

  for (const m of current.marks ?? []) {
    const p = prevById.get(m.id);
    const nowHas = markHasNote(m);
    const prevHas = markHasNote(p);
    if (!p) {
      if (nowHas) marksWithNoteChanged = true;
      else marksWithoutNoteChanged = true;
      continue;
    }
    if ((m.note ?? "") !== (p.note ?? "")) {
      if (nowHas || prevHas) marksWithNoteChanged = true;
      if (!nowHas || !prevHas) marksWithoutNoteChanged = true;
    }
    if (m.start !== p.start || m.end !== p.end) {
      if (nowHas) marksWithNoteChanged = true;
      else marksWithoutNoteChanged = true;
    }
  }
  for (const p of prev.marks ?? []) {
    if (curById.has(p.id)) continue;
    if (markHasNote(p)) marksWithNoteChanged = true;
    else marksWithoutNoteChanged = true;
  }

  return { notesChanged, marksWithNoteChanged, marksWithoutNoteChanged };
}

export function buildScoresJson(s: Record<string, number>): string {
  return JSON.stringify(s);
}

export function editorJsonFromPlain(story: string): {
  schemaVersion: number;
  paragraphs: { id: string; text: string }[];
} {
  return {
    schemaVersion: 1,
    paragraphs: story.split("\n").map((text, i) => ({ id: `p-${i}`, text })),
  };
}

export function normalizeAux(raw: unknown): StoryBodyAux {
  if (!raw || typeof raw !== "object") return { marks: [], notes: "" };
  const o = raw as Record<string, unknown>;
  const marksRaw = o.marks;
  const marks: StoryMark[] = Array.isArray(marksRaw)
    ? marksRaw
        .filter(
          (
            m,
          ): m is {
            id: string;
            start: number;
            end: number;
            kind?: string;
            note?: string;
            color?: string;
          } =>
            typeof m === "object" &&
            m != null &&
            typeof (m as StoryMark).id === "string" &&
            typeof (m as StoryMark).start === "number" &&
            typeof (m as StoryMark).end === "number",
        )
        .map((m) => ({
          id: m.id,
          start: Math.max(0, m.start),
          end: Math.max(0, m.end),
          kind: "highlight" as const,
          note: typeof m.note === "string" ? m.note : undefined,
          // Preservar color si es uno de los validos. Sin esto el round-trip
          // a backend perdia el color al recargar (volvia todo amarillo).
          color:
            typeof m.color === "string" && (NOTE_COLORS as ReadonlyArray<string>).includes(m.color)
              ? (m.color as StoryMarkColor)
              : undefined,
        }))
    : [];
  const notes = typeof o.notes === "string" ? o.notes : "";
  return { marks, notes };
}

export function shiftMarksAfterReplace(
  marks: StoryMark[],
  start: number,
  end: number,
  newLen: number,
): StoryMark[] {
  const oldLen = end - start;
  const delta = newLen - oldLen;
  const out: StoryMark[] = [];
  for (const m of marks) {
    if (m.end <= start) out.push(m);
    else if (m.start >= end) out.push({ ...m, start: m.start + delta, end: m.end + delta });
  }
  return out;
}

export function requestPayloadFromStored(req: Record<string, unknown>): LastStoryRequest {
  const characters = Array.isArray(req.characters) ? (req.characters as string[]) : [];
  return {
    plot: typeof req.plot === "string" ? req.plot : "",
    story_title: typeof req.story_title === "string" ? req.story_title : null,
    genre: typeof req.genre === "string" ? req.genre : null,
    arc: typeof req.arc === "string" ? req.arc : null,
    characters,
    temperature: typeof req.temperature === "number" ? req.temperature : null,
    max_tokens: typeof req.max_tokens === "number" ? req.max_tokens : null,
    model: typeof req.model === "string" ? req.model : null,
    mode: typeof req.mode === "string" ? req.mode : null,
    experiment_id: typeof req.experiment_id === "string" ? req.experiment_id : null,
    interleaving_aois: Array.isArray(req.interleaving_aois)
      ? (req.interleaving_aois as string[])
      : null,
    interleaving_strategy:
      typeof req.interleaving_strategy === "string" ? req.interleaving_strategy : null,
    character_attributes: Array.isArray(req.character_attributes)
      ? (req.character_attributes as LastStoryRequest["character_attributes"])
      : null,
    plot_schema_aois: Array.isArray(req.plot_schema_aois)
      ? (req.plot_schema_aois as string[])
      : null,
    plot_schema_strategy:
      typeof req.plot_schema_strategy === "string" ? req.plot_schema_strategy : null,
    generation_method: typeof req.generation_method === "string" ? req.generation_method : null,
    num_candidates: typeof req.num_candidates === "number" ? req.num_candidates : undefined,
    selection_policies: Array.isArray(req.selection_policies)
      ? (req.selection_policies as string[])
      : null,
    weighted_policy_weights:
      req.weighted_policy_weights && typeof req.weighted_policy_weights === "object"
        ? (req.weighted_policy_weights as Record<string, number>)
        : null,
  };
}

/** Offset de un (node, offset) dentro del texto concatenado de `root`. */
export function localOffsetIn(root: HTMLElement, node: Node, offset: number): number {
  let count = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let cur = walker.nextNode(); cur; cur = walker.nextNode()) {
    if (cur === node) return count + offset;
    count += (cur.textContent ?? "").length;
  }
  return count;
}
