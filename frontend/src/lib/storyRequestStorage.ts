import { parseLastStoryRequest, type LastStoryRequest } from "@/schemas/last-story-request";
import type { StoryRequest } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// LIB · storage del último request
// ─────────────────────────────────────────────────────────────────────────────

// Persistencia del último pedido de cuento para poder "volver a generar" desde
// Evaluación sin perder el formulario. Vive en sessionStorage (se limpia al
// cerrar la pestaña; un draft viejo no debe sobrevivir entre sesiones).

export const LAST_STORY_REQUEST_KEY = "tesis:lastStoryRequest";
const LAST_STORY_SOURCE_KEY = "tesis:lastStorySource";

export type StoryRequestSource = "requerimiento" | "evaluadores";

// Acepta tanto el StoryRequest recién construido (builders) como un draft ya
// parseado (requestPayloadFromStored): sólo lo serializa a sessionStorage.
export function saveLastStoryRequest(
  payload: StoryRequest | LastStoryRequest,
  source: StoryRequestSource = "requerimiento",
): void {
  try {
    sessionStorage.setItem(LAST_STORY_REQUEST_KEY, JSON.stringify(payload));
    sessionStorage.setItem(LAST_STORY_SOURCE_KEY, source);
  } catch {
    /* ignore quota */
  }
}

export function getLastStorySource(): StoryRequestSource | null {
  try {
    const v = sessionStorage.getItem(LAST_STORY_SOURCE_KEY);
    if (v === "evaluadores" || v === "requerimiento") return v;
  } catch {
    /* ignore */
  }
  return null;
}

// `parseLastStoryRequest` valida con zod + migra estrategias removidas; un draft
// que no matchea cae a null y el form arranca limpio (preferible a romper).
export function loadLastStoryRequest(): LastStoryRequest | null {
  try {
    return parseLastStoryRequest(sessionStorage.getItem(LAST_STORY_REQUEST_KEY));
  } catch {
    return null;
  }
}
