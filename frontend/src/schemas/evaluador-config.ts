import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// SCHEMA · evaluador-config
// ─────────────────────────────────────────────────────────────────────────────

// Form de Evaluadores: mode 3/4 únicamente (interleaving evaluator runs).
// Comparte shape de personajes con `story-request.ts` pero NO usa wizard
// (todas las sections viven en la misma pantalla, no hay steps).
// La validación condicional por mode (chars con name en mode 4, etc.) vive
// en el page (validateBeforeGenerate) — mismo patrón que Requerimiento.

const traitValue = z.number().int().min(1).max(5);

export const evaluadorCharacterTraitsSchema = z.object({
  valentia: traitValue,
  carisma: traitValue,
  bondad: traitValue,
  astucia: traitValue,
  maldad: traitValue,
});

export const evaluadorCharacterSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  isProtagonist: z.boolean(),
  traits: evaluadorCharacterTraitsSchema,
  gender: z.enum(["m", "f"]).optional(),
});

export const evaluadorConfigSchema = z.object({
  // mode 3 (interleaving comparativo) o 4 (con perfiles de personajes).
  mode: z.enum(["3", "4"]),
  model: z.string(),
  strategy: z.string(),
  genre: z.string(),
  arc: z.string(),
  // Min de 5 chars matchea validateBeforeGenerate del page (ev.validation.plotMin).
  plotText: z.string().min(5, "ev.validation.plotMin"),
  chars: z.array(evaluadorCharacterSchema),
  // En Evaluadores las AOIs SIEMPRE están activas (mode 3/4 son comparativos).
  activeAoiNames: z.array(z.string()),
});

export type EvaluadorConfigForm = z.infer<typeof evaluadorConfigSchema>;
export type EvaluadorCharacter = z.infer<typeof evaluadorCharacterSchema>;
