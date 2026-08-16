import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { qk } from "@/api/keys";
import { request, type ApiError } from "@/api/client";
import type { RegistrationStatusResponse, UserMeResponse } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// QUERIES · auth
// ─────────────────────────────────────────────────────────────────────────────

const FIVE_MIN = 5 * 60 * 1000;

function getMe(): Promise<UserMeResponse> {
  return request<UserMeResponse>("/api/me");
}

function getRegistrationStatus(): Promise<RegistrationStatusResponse> {
  return request<RegistrationStatusResponse>("/api/auth/registration");
}

export function useMe(opts?: Partial<UseQueryOptions<UserMeResponse, ApiError>>) {
  return useQuery<UserMeResponse, ApiError>({
    queryKey: qk.auth.me(),
    queryFn: () => getMe(),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

export function useRegistrationStatus(
  opts?: Partial<UseQueryOptions<RegistrationStatusResponse, ApiError>>,
) {
  return useQuery<RegistrationStatusResponse, ApiError>({
    queryKey: qk.auth.registration(),
    queryFn: () => getRegistrationStatus(),
    staleTime: FIVE_MIN,
    ...opts,
  });
}
