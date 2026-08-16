import type { StoryMark, StoryBodyAux } from "@/types/story-marks";
import type { MyGenerationDetail } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// LIB · export de cuento (markdown)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Subset mínimo que `storyToMarkdown` necesita — permite exportar desde
 * Evaluación (que no tiene un MyGenerationDetail completo) reutilizando
 * la misma pipeline.
 */
export type ExportableStory = {
  run_id: string;
  created_at: string | null;
  mode_id: string | null;
  model: string | null;
  document_title: string | null;
  body_plain: string | null;
  story_text: string;
  body_aux_json: StoryBodyAux | null;
};

/** `body_aux_json` viaja como JSON crudo (`unknown`) en `MyGenerationDetail`;
 *  acá lo leemos defensivamente al shape de marcas del editor. */
function readAux(raw: StoryBodyAux | Record<string, unknown> | null | undefined): {
  marks: StoryMark[];
  notes: string;
} {
  const a = (raw ?? {}) as StoryBodyAux;
  return {
    marks: Array.isArray(a.marks) ? a.marks : [],
    notes: typeof a.notes === "string" ? a.notes : "",
  };
}

export type ExportEvaluation = {
  scores?: Record<string, number>;
  scoreLabels?: Record<string, string>;
  average?: number;
  judge?: {
    model?: string;
    novelty?: number | null;
    sensicality?: number | null;
    pragmaticality?: number | null;
    // Agregados en Paso 4 (2026-05-15); generaciones previas vienen sin estos.
    desarrollo_personajes?: number | null;
    cierre_resolucion?: number | null;
    justification?: string | null;
    averageScore?: number | null;
  } | null;
};

function yamlEscape(v: string | null | undefined): string {
  if (v == null) return "null";
  const s = String(v);
  if (/^[\w\-:/ .]+$/.test(s) && !s.includes(":")) return s;
  return JSON.stringify(s);
}

function stripLeadingTitleLine(body: string, title: string | null): string {
  if (!title) return body.trim();
  const lines = body.split(/\r?\n/);
  const first = (lines[0] ?? "").trim();
  const normalized = first
    .replace(/^#\s*/, "")
    .replace(/^\*+\s*|\s*\*+$/g, "")
    .trim();
  const tituloM = normalized.match(/^(?:título|title)\s*:\s*(.+)$/i);
  if (tituloM && tituloM[1].trim() === title.trim()) {
    return lines.slice(1).join("\n").trimStart();
  }
  if (normalized === title.trim()) {
    return lines.slice(1).join("\n").trimStart();
  }
  return body.trim();
}

function extractMarkSnippet(storyBody: string, mark: StoryMark): string {
  const s = Math.max(0, Math.min(mark.start, storyBody.length));
  const e = Math.max(s, Math.min(mark.end, storyBody.length));
  return storyBody.slice(s, e);
}

/**
 * Convierte un detalle de generación a Markdown con frontmatter.
 * Puro (no toca el DOM). Incluye:
 * - Frontmatter YAML: runId, createdAt, modeId, model, title.
 * - Título como `# {title}`.
 * - Cuerpo del cuento.
 * - Notas generales (si hay).
 * - Anexo con subrayados + notas por cada marca (si hay).
 * - Bloque de evaluación (scores + LLM judge) si se pasa.
 */
export function storyToMarkdown(
  detail: ExportableStory | MyGenerationDetail,
  evaluation?: ExportEvaluation,
): string {
  const title = detail.document_title?.trim() || detail.run_id;
  const body = (detail.body_plain ?? detail.story_text ?? "").trim();
  const bodyNoTitle = stripLeadingTitleLine(body, detail.document_title ?? null);
  const aux = readAux(detail.body_aux_json);
  const marks = aux.marks.filter((m) => m.end > m.start);
  const notes = aux.notes.trim();

  const lines: string[] = [];
  lines.push("---");
  lines.push(`runId: ${yamlEscape(detail.run_id)}`);
  lines.push(`createdAt: ${yamlEscape(detail.created_at ?? null)}`);
  lines.push(`modeId: ${yamlEscape(detail.mode_id ?? null)}`);
  lines.push(`model: ${yamlEscape(detail.model ?? null)}`);
  lines.push(`title: ${yamlEscape(title)}`);
  lines.push("---");
  lines.push("");
  lines.push(`# ${title}`);
  lines.push("");
  lines.push(bodyNoTitle || "_(Cuento vacío.)_");

  if (notes) {
    lines.push("");
    lines.push("## Notas");
    lines.push("");
    lines.push(notes);
  }

  if (marks.length > 0) {
    lines.push("");
    lines.push("## Subrayados");
    lines.push("");
    const sorted = [...marks].sort((a, b) => a.start - b.start);
    for (const [i, m] of sorted.entries()) {
      const snippet = extractMarkSnippet(body, m).replace(/\s+/g, " ").trim();
      lines.push(`${i + 1}. “${snippet}”`);
      const note = (m.note ?? "").trim();
      if (note) {
        lines.push(`   - ${note.replace(/\r?\n/g, "\n   - ")}`);
      }
    }
  }

  if (evaluation && (evaluation.scores || evaluation.judge)) {
    lines.push("");
    lines.push("## Evaluación");
    lines.push("");
    if (evaluation.scores) {
      lines.push("### Rúbrica humana");
      lines.push("");
      lines.push("| Criterio | Puntaje |");
      lines.push("| --- | ---: |");
      for (const [k, v] of Object.entries(evaluation.scores)) {
        const label = evaluation.scoreLabels?.[k] ?? k;
        lines.push(`| ${label} | ${v}/10 |`);
      }
      if (evaluation.average != null) {
        lines.push(`| **Promedio** | **${evaluation.average.toFixed(1)}/10** |`);
      }
      lines.push("");
    }
    const j = evaluation.judge;
    const hasAnyScore =
      j?.novelty != null ||
      j?.sensicality != null ||
      j?.pragmaticality != null ||
      j?.desarrollo_personajes != null ||
      j?.cierre_resolucion != null;
    if (j && (hasAnyScore || j.justification)) {
      lines.push("### LLM juez");
      lines.push("");
      if (j.model) lines.push(`- Modelo: \`${j.model}\``);
      if (j.sensicality != null) lines.push(`- Sentido: ${j.sensicality}`);
      if (j.novelty != null) lines.push(`- Originalidad: ${j.novelty}`);
      if (j.pragmaticality != null) lines.push(`- Naturalidad: ${j.pragmaticality}`);
      if (j.desarrollo_personajes != null)
        lines.push(`- Desarrollo de personajes: ${j.desarrollo_personajes}`);
      if (j.cierre_resolucion != null) lines.push(`- Cierre / resolución: ${j.cierre_resolucion}`);
      if (j.averageScore != null) lines.push(`- Promedio: ${j.averageScore}`);
      if (j.justification) {
        lines.push("");
        lines.push(j.justification);
      }
    }
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}

/** Genera un nombre de archivo seguro a partir del título y el runId. */
export function buildExportFilename(title: string | null, runId: string, ext: string): string {
  const base = (title && title.trim()) || runId;
  const slug = base
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "cuento"}.${ext}`;
}

/** Dispara la descarga de un texto como archivo. Sin dependencias externas. */
export function downloadTextFile(filename: string, content: string, mime: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Liberar la URL después de un tick para que el browser la consuma.
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
