import { useMutation, useQueryClient, type UseMutationOptions } from "@tanstack/react-query";
import { qk } from "@/api/keys";
import { publicEvaluatorFingerprintHeaders, request, type ApiError } from "@/api/client";
import { type SurveyKey } from "@/types/evaluator";
import type {
  HumanEvaluationSaveResponse,
  HumanRubricEvaluationRequest,
  OkResponse,
  PublicPairCreate,
  PublicPairEvalIn,
  PublicPairOut,
} from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// MUTATIONS · evaluator
// ─────────────────────────────────────────────────────────────────────────────

// Rúbrica humana autenticada (/evaluacion + MisGeneraciones). Fetcher canónico
// reutilizado por mutations/stories y la página de detalle.
export function postHumanEvaluation(
  body: HumanRubricEvaluationRequest,
): Promise<HumanEvaluationSaveResponse> {
  return request<HumanEvaluationSaveResponse>("/api/human-evaluation", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function postPublicPair(body: PublicPairCreate): Promise<PublicPairOut> {
  return request<PublicPairOut>("/api/public/pairs", {
    method: "POST",
    headers: publicEvaluatorFingerprintHeaders(),
    body: JSON.stringify(body),
  });
}

function postPublicPairEvaluation(pairId: string, body: PublicPairEvalIn): Promise<OkResponse> {
  return request<OkResponse>(`/api/public/pairs/${pairId}/evaluation`, {
    method: "POST",
    headers: publicEvaluatorFingerprintHeaders(),
    body: JSON.stringify(body),
  });
}

function postPublicPairSurvey(
  pairId: string,
  body: Partial<Record<SurveyKey, string>>,
): Promise<OkResponse> {
  return request<OkResponse>(`/api/public/pairs/${pairId}/survey`, {
    method: "POST",
    headers: publicEvaluatorFingerprintHeaders(),
    body: JSON.stringify(body),
  });
}

// `onSuccess` interno se compone con el del consumer (no se sobreescribe por
// spread). Ver nota en mutations/auth.ts.

export function useCreatePublicPair(
  opts?: Partial<UseMutationOptions<PublicPairOut, ApiError, PublicPairCreate>>,
) {
  return useMutation<PublicPairOut, ApiError, PublicPairCreate>({
    ...opts,
    mutationFn: (body) => postPublicPair(body),
  });
}

type PublicPairEvalVars = { pairId: string; body: PublicPairEvalIn };

export function useSubmitPublicPairEvaluation(
  opts?: Partial<UseMutationOptions<OkResponse, ApiError, PublicPairEvalVars>>,
) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<OkResponse, ApiError, PublicPairEvalVars>({
    ...rest,
    mutationFn: ({ pairId, body }) => postPublicPairEvaluation(pairId, body),
    onSuccess: (...args) => {
      const [, vars] = args;
      qc.invalidateQueries({ queryKey: qk.evaluator.pair(vars.pairId) });
      return userOnSuccess?.(...args);
    },
  });
}

type PublicPairSurveyVars = { pairId: string; body: Partial<Record<SurveyKey, string>> };

export function useSubmitPublicPairSurvey(
  opts?: Partial<UseMutationOptions<OkResponse, ApiError, PublicPairSurveyVars>>,
) {
  return useMutation<OkResponse, ApiError, PublicPairSurveyVars>({
    ...opts,
    mutationFn: ({ pairId, body }) => postPublicPairSurvey(pairId, body),
  });
}
