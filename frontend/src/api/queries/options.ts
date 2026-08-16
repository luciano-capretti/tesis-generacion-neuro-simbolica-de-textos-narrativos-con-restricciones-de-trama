import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { qk } from "@/api/keys";
import { request, type ApiError } from "@/api/client";
import type { AoisResponse, ExperimentsResponse, OptionsResponse } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// QUERIES · options
// ─────────────────────────────────────────────────────────────────────────────

// Opciones del backend cambian rara vez (modos/aois/experiments son configuracion).
const THIRTY_MIN = 30 * 60 * 1000;

function getOptions(): Promise<OptionsResponse> {
  return request<OptionsResponse>("/api/options");
}

function getAois(): Promise<AoisResponse> {
  return request<AoisResponse>("/api/aois");
}

function getExperiments(): Promise<ExperimentsResponse> {
  return request<ExperimentsResponse>("/api/experiments");
}

export function useOptions(opts?: Partial<UseQueryOptions<OptionsResponse, ApiError>>) {
  return useQuery<OptionsResponse, ApiError>({
    queryKey: qk.options.modes(),
    queryFn: () => getOptions(),
    staleTime: THIRTY_MIN,
    ...opts,
  });
}

export function useAois(opts?: Partial<UseQueryOptions<AoisResponse, ApiError>>) {
  return useQuery<AoisResponse, ApiError>({
    queryKey: qk.options.aois(),
    queryFn: () => getAois(),
    staleTime: THIRTY_MIN,
    ...opts,
  });
}

export function useExperiments(opts?: Partial<UseQueryOptions<ExperimentsResponse, ApiError>>) {
  return useQuery<ExperimentsResponse, ApiError>({
    queryKey: qk.options.experiments(),
    queryFn: () => getExperiments(),
    staleTime: THIRTY_MIN,
    ...opts,
  });
}
