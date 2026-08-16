import { useMutation, useQueryClient, type UseMutationOptions } from "@tanstack/react-query";
import { qk } from "@/api/keys";
import { request, type ApiError } from "@/api/client";
import type {
  ChangePasswordRequest,
  LoginRequest,
  OkResponse,
  RegisterRequest,
} from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// MUTATIONS · auth
// ─────────────────────────────────────────────────────────────────────────────

function postAuthLogin(body: LoginRequest): Promise<OkResponse> {
  return request<OkResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(body) });
}

function postAuthRegister(body: RegisterRequest): Promise<OkResponse> {
  return request<OkResponse>("/api/auth/register", { method: "POST", body: JSON.stringify(body) });
}

function postAuthChangePassword(body: ChangePasswordRequest): Promise<OkResponse> {
  return request<OkResponse>("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function postAuthLogout(): Promise<OkResponse> {
  return request<OkResponse>("/api/auth/logout", { method: "POST" });
}

// Patron: extraer `onSuccess` del consumer y COMPONERLO con el interno (que
// invalida / limpia cache). Spread + override por opts seria trampa silenciosa:
// el consumer pasaria su onSuccess y la invalidacion se perderia sin warning.
// Spread `...args` mantiene el reenvio agnostico a la firma exacta de TQ.

export function useLogin(opts?: Partial<UseMutationOptions<OkResponse, ApiError, LoginRequest>>) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<OkResponse, ApiError, LoginRequest>({
    ...rest,
    mutationFn: (body) => postAuthLogin(body),
    onSuccess: (...args) => {
      qc.invalidateQueries({ queryKey: qk.auth.me() });
      return userOnSuccess?.(...args);
    },
  });
}

export function useRegister(opts?: Partial<UseMutationOptions<OkResponse, ApiError, RegisterRequest>>) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<OkResponse, ApiError, RegisterRequest>({
    ...rest,
    mutationFn: (body) => postAuthRegister(body),
    onSuccess: (...args) => {
      qc.invalidateQueries({ queryKey: qk.auth.me() });
      return userOnSuccess?.(...args);
    },
  });
}

export function useChangePassword(
  opts?: Partial<UseMutationOptions<OkResponse, ApiError, ChangePasswordRequest>>,
) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<OkResponse, ApiError, ChangePasswordRequest>({
    ...rest,
    mutationFn: (body) => postAuthChangePassword(body),
    // El backend revoca la sesión y borra la cookie: el cache quedó stale,
    // se limpia como en logout y el page redirige a /login.
    onSuccess: (...args) => {
      qc.clear();
      return userOnSuccess?.(...args);
    },
  });
}

export function useLogout(opts?: Partial<UseMutationOptions<OkResponse, ApiError, void>>) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<OkResponse, ApiError, void>({
    ...rest,
    mutationFn: () => postAuthLogout(),
    // Sesion termino: todas las queries son stale, mejor limpiar el cache.
    onSuccess: (...args) => {
      qc.clear();
      return userOnSuccess?.(...args);
    },
  });
}
