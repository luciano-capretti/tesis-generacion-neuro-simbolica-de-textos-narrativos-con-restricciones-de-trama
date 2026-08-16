import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { qk } from "@/api/keys";
import { request, type ApiError } from "@/api/client";
import type {
  EvaluatorPresetsResponse,
  PublicNextPresetResponse,
  PublicPairOut,
  PublicPresetsResponse,
} from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// QUERIES · evaluator
// ─────────────────────────────────────────────────────────────────────────────

// Presets son configuracion (interleaving_experiments.json): rara vez cambian.
const THIRTY_MIN = 30 * 60 * 1000;

// Presets autenticados (con interleaving_aois): seed de /requerimiento y
// /evaluadores. El flujo público (/api/public/presets) blinda esos campos.
function getEvaluatorPresets(): Promise<EvaluatorPresetsResponse> {
  return request<EvaluatorPresetsResponse>("/api/evaluator-presets");
}

function getPublicPresets(): Promise<PublicPresetsResponse> {
  return request<PublicPresetsResponse>("/api/public/presets");
}

function getPublicNextPreset(): Promise<PublicNextPresetResponse> {
  return request<PublicNextPresetResponse>("/api/public/presets/next");
}

function getPublicPair(pairId: string): Promise<PublicPairOut> {
  return request<PublicPairOut>(`/api/public/pairs/${pairId}`);
}

export function useEvaluatorPresets(
  opts?: Partial<UseQueryOptions<EvaluatorPresetsResponse, ApiError>>,
) {
  return useQuery<EvaluatorPresetsResponse, ApiError>({
    queryKey: qk.options.presets(),
    queryFn: () => getEvaluatorPresets(),
    staleTime: THIRTY_MIN,
    ...opts,
  });
}

export function usePublicPresets(opts?: Partial<UseQueryOptions<PublicPresetsResponse, ApiError>>) {
  return useQuery<PublicPresetsResponse, ApiError>({
    queryKey: qk.evaluator.presets(),
    queryFn: () => getPublicPresets(),
    // Lista estatica: cache largo. El balanceo vive en useNextPresetId.
    staleTime: THIRTY_MIN,
    ...opts,
  });
}

export function useNextPresetId(
  opts?: Partial<UseQueryOptions<PublicNextPresetResponse, ApiError>>,
) {
  return useQuery<PublicNextPresetResponse, ApiError>({
    queryKey: qk.evaluator.nextPreset(),
    queryFn: () => getPublicNextPreset(),
    // Sin cache: el balanceo se recalcula server-side a partir de
    // story_pairs en cada mount.
    staleTime: 0,
    ...opts,
  });
}

export function usePublicPair(
  pairId: string,
  opts?: Partial<UseQueryOptions<PublicPairOut, ApiError>>,
) {
  return useQuery<PublicPairOut, ApiError>({
    queryKey: qk.evaluator.pair(pairId),
    queryFn: () => getPublicPair(pairId),
    enabled: Boolean(pairId),
    ...opts,
  });
}
