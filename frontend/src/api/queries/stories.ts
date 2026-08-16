import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { qk } from "@/api/keys";
import { request, type ApiError } from "@/api/client";
import type {
  DocumentRevisionPair,
  DocumentRevisionsResponse,
  MyCountersResponse,
  MyEvaluationsPage,
  MyGenerationDetail,
  MyGenerationsModesResponse,
  MyGenerationsPage,
  MyStatsResponse,
} from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// QUERIES · stories
// ─────────────────────────────────────────────────────────────────────────────

const THIRTY_SEC = 30 * 1000;

// Tipos del query-builder del listado: viven en el FE (no son contrato del
// wire). Los `created_after` / `mode_id` viajan como query-string snake_case.
export type MyGenerationsOrder = "asc" | "desc";

export interface MyGenerationsQuery {
  limit?: number;
  offset?: number;
  q?: string;
  modeId?: string;
  createdAfter?: string; // ISO
  order?: MyGenerationsOrder;
  favorites?: boolean;
}

function getMyCounters(): Promise<MyCountersResponse> {
  return request<MyCountersResponse>("/api/my/counters");
}

function getMyStats(): Promise<MyStatsResponse> {
  return request<MyStatsResponse>("/api/my/stats");
}

function getMyGenerationsModes(): Promise<MyGenerationsModesResponse> {
  return request<MyGenerationsModesResponse>("/api/my/generations/modes");
}

export function getMyGenerations(params: MyGenerationsQuery = {}): Promise<MyGenerationsPage> {
  const sp = new URLSearchParams();
  sp.set("limit", String(params.limit ?? 50));
  sp.set("offset", String(params.offset ?? 0));
  if (params.q) sp.set("q", params.q);
  if (params.modeId) sp.set("mode_id", params.modeId);
  if (params.createdAfter) sp.set("created_after", params.createdAfter);
  if (params.order) sp.set("order", params.order);
  if (params.favorites) sp.set("favorites", "true");
  return request<MyGenerationsPage>(`/api/my/generations?${sp.toString()}`);
}

function getMyGeneration(generationId: string): Promise<MyGenerationDetail> {
  return request<MyGenerationDetail>(`/api/my/generations/${generationId}`);
}

function getMyEvaluations(
  params: { limit?: number; offset?: number } = {},
): Promise<MyEvaluationsPage> {
  const sp = new URLSearchParams();
  sp.set("limit", String(params.limit ?? 100));
  sp.set("offset", String(params.offset ?? 0));
  return request<MyEvaluationsPage>(`/api/my/evaluations?${sp.toString()}`);
}

function getDocumentRevisions(documentId: string): Promise<DocumentRevisionsResponse> {
  return request<DocumentRevisionsResponse>(`/api/my/documents/${documentId}/revisions`);
}

function getDocumentRevision(
  documentId: string,
  revisionId: string,
): Promise<DocumentRevisionPair> {
  return request<DocumentRevisionPair>(
    `/api/my/documents/${documentId}/revisions/${revisionId}`,
  );
}

// Counters cambian con cada generacion nueva. 30s evita refetch ruidoso pero
// mantiene los numeros casi al dia. En home / dashboards.
export function useMyCounters(opts?: Partial<UseQueryOptions<MyCountersResponse, ApiError>>) {
  return useQuery<MyCountersResponse, ApiError>({
    queryKey: qk.stories.counters(),
    queryFn: () => getMyCounters(),
    staleTime: THIRTY_SEC,
    ...opts,
  });
}

export function useMyStats(opts?: Partial<UseQueryOptions<MyStatsResponse, ApiError>>) {
  return useQuery<MyStatsResponse, ApiError>({
    queryKey: qk.stories.stats(),
    queryFn: () => getMyStats(),
    staleTime: THIRTY_SEC,
    ...opts,
  });
}

// Listas: staleTime 0 (refetchOnMount: "always" del provider revalida en cada
// mount). TQ dedupea requests concurrentes igual.
export function useMyGenerations(
  params: MyGenerationsQuery = {},
  opts?: Partial<UseQueryOptions<MyGenerationsPage, ApiError>>,
) {
  return useQuery<MyGenerationsPage, ApiError>({
    queryKey: qk.stories.list(params as Record<string, unknown>),
    queryFn: () => getMyGenerations(params),
    ...opts,
  });
}

// staleTime 5min (no 0 como las listas): esto es metadata derivada (modos
// distintos que el user ya uso), cambia solo cuando el user genera un cuento
// de modo nuevo. Usado en dropdowns de filtro.
export function useMyGenerationsModes(opts?: Partial<UseQueryOptions<MyGenerationsModesResponse, ApiError>>) {
  return useQuery<MyGenerationsModesResponse, ApiError>({
    queryKey: [...qk.stories.all(), "modes"] as const,
    queryFn: () => getMyGenerationsModes(),
    staleTime: 5 * 60 * 1000,
    ...opts,
  });
}

export function useMyGeneration(
  generationId: string,
  opts?: Partial<UseQueryOptions<MyGenerationDetail, ApiError>>,
) {
  return useQuery<MyGenerationDetail, ApiError>({
    queryKey: qk.stories.detail(generationId),
    queryFn: () => getMyGeneration(generationId),
    enabled: Boolean(generationId),
    ...opts,
  });
}

type MyEvaluations = Awaited<ReturnType<typeof getMyEvaluations>>;

export function useDocumentRevisions(
  docId: string,
  opts?: Partial<UseQueryOptions<DocumentRevisionsResponse, ApiError>>,
) {
  return useQuery<DocumentRevisionsResponse, ApiError>({
    queryKey: qk.stories.revisions(docId),
    queryFn: () => getDocumentRevisions(docId),
    enabled: Boolean(docId),
    ...opts,
  });
}

export function useDocumentRevision(
  docId: string,
  revisionId: string,
  opts?: Partial<UseQueryOptions<DocumentRevisionPair, ApiError>>,
) {
  return useQuery<DocumentRevisionPair, ApiError>({
    queryKey: [...qk.stories.revisions(docId), revisionId] as const,
    queryFn: () => getDocumentRevision(docId, revisionId),
    enabled: Boolean(docId) && Boolean(revisionId),
    ...opts,
  });
}

export function useMyEvaluations(
  params: { limit?: number; offset?: number } = {},
  opts?: Partial<UseQueryOptions<MyEvaluations, ApiError>>,
) {
  return useQuery<MyEvaluations, ApiError>({
    queryKey: [...qk.stories.all(), "evaluations", params] as const,
    queryFn: () => getMyEvaluations(params),
    ...opts,
  });
}
