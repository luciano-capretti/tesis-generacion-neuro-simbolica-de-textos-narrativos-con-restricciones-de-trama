/**
 * Cliente HTTP unificado hacia `/api/*` (proxy Vite -> FastAPI).
 *
 * Acepta `init.signal` para integrar con TanStack Query (cancela queries en
 * unmount sin esfuerzo extra). Mantiene `credentials: "same-origin"` para
 * adjuntar la cookie de sesion del SPA.
 */

import { parseEvaluatorFingerprint } from "@/schemas/evaluator-fingerprint";

// ─────────────────────────────────────────────────────────────────────────────
// HTTP CLIENT · request unificado
// ─────────────────────────────────────────────────────────────────────────────

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

async function parseDetail(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown };
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail)) {
      return data.detail.map((d: { msg?: string }) => d?.msg || String(d)).join("; ");
    }
  } catch {
    /* ignore */
  }
  return res.statusText || "Error desconocido";
}

const EVALUATOR_FP_STORAGE_KEY = "tesis-evaluator-client-fingerprint";
const EVALUATOR_FP_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 2 semanas

export function publicEvaluatorFingerprintHeaders(): Record<string, string> {
  try {
    if (typeof window === "undefined") return {};
    const stored = parseEvaluatorFingerprint(localStorage.getItem(EVALUATOR_FP_STORAGE_KEY));
    const isExpired = stored === null || Date.now() - stored.issuedAt > EVALUATOR_FP_TTL_MS;
    if (isExpired) {
      const next = { fp: crypto.randomUUID(), issuedAt: Date.now() };
      localStorage.setItem(EVALUATOR_FP_STORAGE_KEY, JSON.stringify(next));
      return { "x-client-fingerprint": next.fp };
    }
    return { "x-client-fingerprint": stored.fp };
  } catch {
    return {};
  }
}

/**
 * Helper para mostrar errores de mutations/queries de TQ en la UI.
 * Centraliza el unwrap de `ApiError.detail` vs `unknown` para no repetir
 * `err instanceof ApiError ? err.detail : String(err)` en cada pagina.
 */
export function apiErrorMessage(err: unknown): string | null {
  if (err == null) return null;
  if (err instanceof ApiError) return err.detail;
  return String(err);
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    throw new ApiError(res.status, await parseDetail(res));
  }
  return res.json() as Promise<T>;
}
