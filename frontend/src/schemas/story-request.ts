import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// SCHEMA · story request (wizard)
// ─────────────────────────────────────────────────────────────────────────────

// ── Step 1: config (modo, modelos, metodo) ───────────────────────────────────
// `model` y `judgeModel` opcionales (string vacio = "usar default del backend").
// `generationMethod` aplica solo a algunos modos (modeHasGenMethod); validacion
// condicional vive en el page (validateBeforeReview).
// NO usar .default(): hace que z.input divergra de z.output y rompe el typing
// de zodResolver vs useForm<T>. Los defaults del form los provee useForm().
export const configStepSchema = z.object({
  mode: z.string().min(1, "req.config.modeRequired"),
  model: z.string(),
  judgeModel: z.string(),
  generationMethod: z.string(),
  strategyBase: z.string(),
  // Temperatura del LLM. Range alineado con BE (StoryRequest.temperature 0..2).
  temperature: z.number().min(0).max(2),
});

// ── Step 2: plot ─────────────────────────────────────────────────────────────
export const plotStepSchema = z.object({
  storyTitle: z.string(),
  // Min de 5 chars matchea validateBeforeReview del page (req.validation.plotMin).
  plotText: z.string().min(5, "req.validation.plotMin"),
});

// ── Step 3: characters ───────────────────────────────────────────────────────
// Las traits son enteros [1..5]. El shape coincide con CharacterAttributes
// del backend (valentia/bondad/astucia/maldad/carisma).
const traitValue = z.number().int().min(1).max(5);
export const characterTraitsSchema = z.object({
  valentia: traitValue,
  carisma: traitValue,
  bondad: traitValue,
  astucia: traitValue,
  maldad: traitValue,
});

// El name puede quedar vacio para chars "placeholder" no-renombrados; el page
// filtra los validos antes de mandar al backend (named = chars.filter(c.name)).
// La validacion de "al menos un char con name" en mode 4 vive en
// validateBeforeReview (depende del mode, no del schema puro).
export const characterSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  isProtagonist: z.boolean(),
  traits: characterTraitsSchema,
  gender: z.enum(["m", "f"]).optional(),
});

export const charactersStepSchema = z.object({
  chars: z.array(characterSchema),
});

// ── Step 4: forma (genero, arco) ─────────────────────────────────────────────
// genre y arc pueden quedar vacios en mode 0; validacion condicional en
// validateBeforeReview del page.
export const formaStepSchema = z.object({
  genre: z.string(),
  arc: z.string(),
});

// ── Step 5: aois ─────────────────────────────────────────────────────────────
// activeAoiNames vive como string[] en el form (RHF necesita serializable).
// El page convierte con [].includes() para el efecto del Set viejo.
export const aoisStepSchema = z.object({
  activeAoiNames: z.array(z.string()),
  // null = "sin preset"; el resto = id del preset interleaving.
  selectedInterleavingPresetId: z.string().nullable(),
});

// ── Global merge ─────────────────────────────────────────────────────────────
// Para usar como resolver de useForm. Cada step valida solo su slice via
// form.trigger(stepFieldNames).
export const storyRequestSchema = configStepSchema
  .merge(plotStepSchema)
  .merge(charactersStepSchema)
  .merge(formaStepSchema)
  .merge(aoisStepSchema);

export type StoryRequestForm = z.infer<typeof storyRequestSchema>;
export type StoryRequestCharacter = z.infer<typeof characterSchema>;
export type StoryRequestCharacterTraits = z.infer<typeof characterTraitsSchema>;

// Field names por step. El wizard los usa para form.trigger(...) en cada
// goNext. Mantener sincronizado si se agregan/quitan fields a los slices.
export const STEP_FIELDS = {
  config: ["mode", "model", "judgeModel", "generationMethod", "strategyBase", "temperature"],
  plot: ["storyTitle", "plotText"],
  characters: ["chars"],
  forma: ["genre", "arc"],
  aois: ["activeAoiNames", "selectedInterleavingPresetId"],
} as const satisfies Record<string, ReadonlyArray<keyof StoryRequestForm>>;

export type StoryRequestStepKey = keyof typeof STEP_FIELDS;
