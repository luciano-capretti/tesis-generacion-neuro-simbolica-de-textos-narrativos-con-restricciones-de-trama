import { useMutation, useQueryClient, type UseMutationOptions } from "@tanstack/react-query";
import { qk } from "@/api/keys";
import { postHumanEvaluation } from "@/api/mutations/evaluator";
import { ApiError, request } from "@/api/client";
import type { StoryBodyAux } from "@/types/story-marks";
import type {
  DocumentPatchResponse,
  GenerationFavoriteResponse,
  HumanEvaluationSaveResponse,
  HumanRubricEvaluationRequest,
  RefineSpanResponse,
  StoryGenerationResponse,
  StoryJobCreated,
  StoryJobStatus,
  StoryRequest,
  SuggestionResolveResponse,
} from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// MUTATIONS · stories
// ─────────────────────────────────────────────────────────────────────────────

export function setGenerationFavorite(
  generationId: string,
  isFavorite: boolean,
): Promise<GenerationFavoriteResponse> {
  return request<GenerationFavoriteResponse>(`/api/my/generations/${generationId}/favorite`, {
    method: "PATCH",
    body: JSON.stringify({ is_favorite: isFavorite }),
  });
}

export function patchMyDocument(
  documentId: string,
  body: {
    body_plain?: string;
    body_editor_json?: unknown;
    body_aux_json?: StoryBodyAux;
    title?: string | null;
  },
): Promise<DocumentPatchResponse> {
  return request<DocumentPatchResponse>(`/api/my/documents/${documentId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function postRefineSpan(
  generationId: string,
  body: { full_text: string; start: number; end: number; instructions: string },
): Promise<RefineSpanResponse> {
  return request<RefineSpanResponse>(`/api/my/generations/${generationId}/refine`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function patchLlmSuggestion(
  suggestionId: string,
  body: { status: "accepted" | "rejected"; resolved_revision_id?: string | null },
): Promise<SuggestionResolveResponse> {
  return request<SuggestionResolveResponse>(`/api/my/suggestions/${suggestionId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

// Polea el estado del job hasta que termina. Intervalo inicial 1s; sube a 2s
// después de 10s para no martillar el server en generaciones largas. Timeout
// total 20 minutos (modos 3/4 con multi-candidate pueden tardar).
async function pollStoryJob(jobId: string): Promise<StoryGenerationResponse> {
  const startedAt = Date.now();
  const MAX_MS = 20 * 60 * 1000;
  let intervalMs = 1000;
  for (;;) {
    const status = await request<StoryJobStatus>(`/api/story/jobs/${jobId}`);
    if (status.status === "completed") {
      if (!status.result) throw new ApiError(500, "Job completado sin resultado");
      return status.result;
    }
    if (status.status === "failed") {
      throw new ApiError(status.error_status ?? 500, status.error_message ?? "Fallo al generar el cuento");
    }
    if (Date.now() - startedAt > MAX_MS) {
      throw new ApiError(504, "Timeout esperando la generación del cuento");
    }
    if (Date.now() - startedAt > 10_000) intervalMs = 2000;
    await new Promise<void>((r) => setTimeout(r, intervalMs));
  }
}

// Crea un job en background y polea hasta que termina. La superficie (Promise<
// StoryGenerationResponse>) es idéntica al flujo síncrono, así los consumidores
// no cambian.
function postStory(body: StoryRequest): Promise<StoryGenerationResponse> {
  return request<StoryJobCreated>("/api/story/jobs", {
    method: "POST",
    body: JSON.stringify(body),
  }).then((job) => pollStoryJob(job.job_id));
}

// `onSuccess` interno se compone con el del consumer (no se sobreescribe por
// spread). Ver nota en mutations/auth.ts.

export function useCreateStory(
  opts?: Partial<UseMutationOptions<StoryGenerationResponse, ApiError, StoryRequest>>,
) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<StoryGenerationResponse, ApiError, StoryRequest>({
    ...rest,
    mutationFn: (body) => postStory(body),
    onSuccess: (...args) => {
      qc.invalidateQueries({ queryKey: qk.stories.all() });
      return userOnSuccess?.(...args);
    },
  });
}

type FavoriteVars = { generationId: string; isFavorite: boolean };

export function useToggleFavorite(
  opts?: Partial<UseMutationOptions<GenerationFavoriteResponse, ApiError, FavoriteVars>>,
) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<GenerationFavoriteResponse, ApiError, FavoriteVars>({
    ...rest,
    mutationFn: ({ generationId, isFavorite }) =>
      setGenerationFavorite(generationId, isFavorite),
    onSuccess: (...args) => {
      const [, vars] = args;
      qc.invalidateQueries({ queryKey: qk.stories.list() });
      qc.invalidateQueries({ queryKey: qk.stories.detail(vars.generationId) });
      return userOnSuccess?.(...args);
    },
  });
}

type PatchDocVars = {
  documentId: string;
  body: Parameters<typeof patchMyDocument>[1];
};

export function usePatchMyDocument(
  opts?: Partial<
    UseMutationOptions<Awaited<ReturnType<typeof patchMyDocument>>, ApiError, PatchDocVars>
  >,
) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<Awaited<ReturnType<typeof patchMyDocument>>, ApiError, PatchDocVars>({
    ...rest,
    mutationFn: ({ documentId, body }) => patchMyDocument(documentId, body),
    onSuccess: (...args) => {
      const [, vars] = args;
      qc.invalidateQueries({ queryKey: qk.stories.revisions(vars.documentId) });
      return userOnSuccess?.(...args);
    },
  });
}

type RefineVars = {
  generationId: string;
  body: Parameters<typeof postRefineSpan>[1];
};

export function useRefineSpan(
  opts?: Partial<
    UseMutationOptions<Awaited<ReturnType<typeof postRefineSpan>>, ApiError, RefineVars>
  >,
) {
  return useMutation<Awaited<ReturnType<typeof postRefineSpan>>, ApiError, RefineVars>({
    ...opts,
    mutationFn: ({ generationId, body }) => postRefineSpan(generationId, body),
  });
}

export function useSubmitHumanEvaluation(
  opts?: Partial<UseMutationOptions<HumanEvaluationSaveResponse, ApiError, HumanRubricEvaluationRequest>>,
) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<HumanEvaluationSaveResponse, ApiError, HumanRubricEvaluationRequest>({
    ...rest,
    mutationFn: (body) => postHumanEvaluation(body),
    onSuccess: (...args) => {
      qc.invalidateQueries({ queryKey: [...qk.stories.all(), "evaluations"] as const });
      return userOnSuccess?.(...args);
    },
  });
}

type ResolveSuggestionVars = {
  suggestionId: string;
  body: Parameters<typeof patchLlmSuggestion>[1];
};

export function useResolveSuggestion(
  opts?: Partial<
    UseMutationOptions<
      Awaited<ReturnType<typeof patchLlmSuggestion>>,
      ApiError,
      ResolveSuggestionVars
    >
  >,
) {
  return useMutation<
    Awaited<ReturnType<typeof patchLlmSuggestion>>,
    ApiError,
    ResolveSuggestionVars
  >({
    ...opts,
    mutationFn: ({ suggestionId, body }) => patchLlmSuggestion(suggestionId, body),
  });
}
