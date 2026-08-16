import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// SCHEMA · last-story-request
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Shape persistido en `sessionStorage["tesis:lastStoryRequest"]` (draft del
 * último pedido, para "volver a generar" desde Evaluación).
 *
 * Mirror laxo del `StoryRequest` generado. Mantener sincronizado: si el backend
 * agrega campos relevantes, agregarlos acá también. Lo consume
 * `loadLastStoryRequest` (@/lib/storyRequestStorage) vía `parseLastStoryRequest`.
 *
 * Cualquier mismatch (campo nuevo / shape distinto) cae a null en safeParse,
 * el form arranca limpio. Es preferible perder el draft a romper el render.
 */

const characterDescription = z
  .object({
    name: z.string().nullable().optional(),
    description: z.string().nullable().optional(),
  })
  .passthrough();

// Mirror de CharacterWithAttributes (wire): los consumers que rehidratan el
// form leen `name`/`description`/`attributes.*` tipados, así que el sub-schema
// los valida. Un draft sin estas claves cae a null (form limpio) por safeParse.
const characterAttributes = z
  .object({
    name: z.string(),
    description: z.string().nullable().optional(),
    attributes: z.object({
      valentia: z.number(),
      bondad: z.number(),
      astucia: z.number(),
      maldad: z.number(),
      carisma: z.number(),
    }),
  })
  .passthrough();

export const lastStoryRequestSchema = z
  .object({
    plot: z.string(),
    story_title: z.string().nullable().optional(),
    genre: z.string().nullable().optional(),
    arc: z.string().nullable().optional(),
    // Opcional: un draft puede no tener personajes nombrados; los consumers
    // leen con `?.`. StoryRequest también los trae opcionales.
    characters: z.array(z.string()).optional(),
    temperature: z.number().nullable().optional(),
    max_tokens: z.number().nullable().optional(),
    model: z.string().nullable().optional(),
    judge_model: z.string().nullable().optional(),
    mode: z.string().nullable().optional(),
    experiment_id: z.string().nullable().optional(),
    interleaving_aois: z.array(z.string()).nullable().optional(),
    interleaving_strategy: z.string().nullable().optional(),
    character_descriptions: z.array(characterDescription).nullable().optional(),
    character_attributes: z.array(characterAttributes).nullable().optional(),
    plot_schema_aois: z.array(z.string()).nullable().optional(),
    plot_schema_strategy: z.string().nullable().optional(),
    generation_method: z.string().nullable().optional(),
    num_candidates: z.number().optional(),
    selection_policies: z.array(z.string()).nullable().optional(),
    weighted_policy_weights: z.record(z.string(), z.number()).nullable().optional(),
    source: z.enum(["requerimiento", "evaluadores"]).nullable().optional(),
  })
  .passthrough();

export type LastStoryRequest = z.infer<typeof lastStoryRequestSchema>;

/**
 * Migración defensiva: la estrategia `"parallel"` fue removida del backend
 * (commit 6cb6646, 2026-05-18) y reemplazada por `"weighted_round_robin"`.
 * Si un draft viejo persistido la trae, la mapeamos a `"round_robin"` (la
 * alternativa más cercana sin pesos) en vez de descartar el draft entero.
 */
function migrateRemovedStrategies(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  const migrated: Record<string, unknown> = { ...record };
  for (const key of ["interleaving_strategy", "plot_schema_strategy"]) {
    if (migrated[key] === "parallel") {
      migrated[key] = "round_robin";
    }
  }
  return migrated;
}

export function parseLastStoryRequest(raw: string | null): LastStoryRequest | null {
  if (!raw) return null;
  try {
    const parsed = migrateRemovedStrategies(JSON.parse(raw));
    const result = lastStoryRequestSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
