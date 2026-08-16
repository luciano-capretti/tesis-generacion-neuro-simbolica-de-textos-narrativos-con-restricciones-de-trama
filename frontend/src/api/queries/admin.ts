import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { qk } from "@/api/keys";
import { type ApiError, request } from "@/api/client";
import type {
  AdminBreakdown,
  AdminGenerationDetail,
  AdminGenerationsPage,
  AdminOverview,
  AdminPairDetail,
  AdminPairsPage,
  AdminRecentActivity,
  AdminTimeseries,
  AdminTopEndpoints,
  AdminUsersPage,
  AdminUserSummary,
  CollectionEvaluators,
  CollectionFunnel,
  CollectionSurveys,
  EvaluatorBalanceState,
  ExperimentDimensions,
  ExperimentWinRate,
  MyGenerationsPage,
  SystemFailures,
  SystemLatency,
  SystemTokens,
} from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// QUERIES · admin
// ─────────────────────────────────────────────────────────────────────────────

// Re-export de los tipos generados que consumen las páginas admin desde acá
// (mantiene el call-site `@/api/queries/admin` sin que tengan que conocer
// `@/types/api`).
export type {
  AdminSurveyItem as SurveyItem,
  CollectionEvaluators,
  CollectionFunnel,
  CollectionSurveys,
  EvaluatorTiming,
  ExperimentDimensions,
  ExperimentWinRate,
  SystemFailures,
  SystemLatency,
  SystemTokens,
} from "@/types/api";

// ── Tipos FE-locales de query/sort (params del cliente, no del wire) ─────────

export type SortDir = "asc" | "desc";
export type AdminActivitySortBy = "ts" | "method" | "path" | "status" | "duration" | "email";
export type AdminUsersSortBy =
  | "email"
  | "display_name"
  | "joined_at"
  | "gens"
  | "evals"
  | "is_admin";
export type AdminGenerationsSortBy = "created_at" | "judge_avg" | "generation_model";

// Mantener en sync con el Literal `DimensionBy` del backend
// (src/domains/admin/repositories/experiment_repository.py).
export type DimensionBy = "mode" | "method" | "strategy" | "model";

export interface AdminActivityFilters {
  limit?: number;
  offset?: number;
  method?: string;
  statusClass?: "2xx" | "3xx" | "4xx" | "5xx" | "error";
  q?: string;
  sortBy?: AdminActivitySortBy;
  sortDir?: SortDir;
}

export interface AdminUsersFilters {
  limit?: number;
  offset?: number;
  q?: string;
  role?: "admin" | "user";
  sortBy?: AdminUsersSortBy;
  sortDir?: SortDir;
}

export interface AdminGenerationsQuery {
  limit?: number;
  offset?: number;
  generationModel?: string;
  judgeModel?: string;
  modeId?: string;
  q?: string;
  sortBy?: AdminGenerationsSortBy;
  sortDir?: SortDir;
}

const THIRTY_SEC = 30 * 1000;
const FIVE_MIN = 5 * 60 * 1000;

// ── Fetchers (inline) ────────────────────────────────────────────────────────

function getAdminOverview(): Promise<AdminOverview> {
  return request<AdminOverview>("/api/admin/overview");
}

function getAdminTimeseries(days: number): Promise<AdminTimeseries> {
  return request<AdminTimeseries>(`/api/admin/timeseries?days=${days}`);
}

function getAdminBreakdown(): Promise<AdminBreakdown> {
  return request<AdminBreakdown>("/api/admin/breakdown");
}

function getAdminTopEndpoints(hours: number, limit: number): Promise<AdminTopEndpoints> {
  return request<AdminTopEndpoints>(`/api/admin/top-endpoints?hours=${hours}&limit=${limit}`);
}

function getAdminRecentActivity(filters: AdminActivityFilters): Promise<AdminRecentActivity> {
  const qs = new URLSearchParams();
  if (filters.limit !== undefined) qs.set("limit", String(filters.limit));
  if (filters.offset !== undefined) qs.set("offset", String(filters.offset));
  if (filters.method) qs.set("method", filters.method);
  if (filters.statusClass) qs.set("status_class", filters.statusClass);
  if (filters.q) qs.set("q", filters.q);
  if (filters.sortBy) qs.set("sort_by", filters.sortBy);
  if (filters.sortDir) qs.set("sort_dir", filters.sortDir);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<AdminRecentActivity>(`/api/admin/recent-activity${suffix}`);
}

function getAdminUsers(params: AdminUsersFilters): Promise<AdminUsersPage> {
  const qs = new URLSearchParams();
  if (params.limit !== undefined) qs.set("limit", String(params.limit));
  if (params.offset !== undefined) qs.set("offset", String(params.offset));
  if (params.q) qs.set("q", params.q);
  if (params.role) qs.set("role", params.role);
  if (params.sortBy) qs.set("sort_by", params.sortBy);
  if (params.sortDir) qs.set("sort_dir", params.sortDir);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<AdminUsersPage>(`/api/admin/users${suffix}`);
}

function getAdminUserSummary(userId: string): Promise<AdminUserSummary> {
  return request<AdminUserSummary>(`/api/admin/users/${userId}/summary`);
}

// Drill-down de generaciones de un usuario (vista /admin/users/:id). Comparte
// el contrato `MyGenerationsPage` con `/api/my/generations` — misma estantería.
function getAdminUserGenerations(
  userId: string,
  params: { limit?: number; offset?: number } = {},
): Promise<MyGenerationsPage> {
  const sp = new URLSearchParams();
  sp.set("limit", String(params.limit ?? 500));
  sp.set("offset", String(params.offset ?? 0));
  return request<MyGenerationsPage>(`/api/admin/users/${userId}/generations?${sp.toString()}`);
}

function getAdminGenerations(params: AdminGenerationsQuery): Promise<AdminGenerationsPage> {
  const sp = new URLSearchParams();
  sp.set("limit", String(params.limit ?? 50));
  sp.set("offset", String(params.offset ?? 0));
  if (params.generationModel) sp.set("generation_model", params.generationModel);
  if (params.judgeModel) sp.set("judge_model", params.judgeModel);
  if (params.modeId) sp.set("mode_id", params.modeId);
  if (params.q) sp.set("q", params.q);
  if (params.sortBy) sp.set("sort_by", params.sortBy);
  if (params.sortDir) sp.set("sort_dir", params.sortDir);
  return request<AdminGenerationsPage>(`/api/admin/generations?${sp.toString()}`);
}

function getAdminGenerationDetail(generationId: string): Promise<AdminGenerationDetail> {
  return request<AdminGenerationDetail>(`/api/admin/generations/${generationId}`);
}

function getAdminPairs(params: { limit?: number; offset?: number }): Promise<AdminPairsPage> {
  const qs = new URLSearchParams();
  qs.set("limit", String(params.limit ?? 100));
  if (params.offset !== undefined) qs.set("offset", String(params.offset));
  return request<AdminPairsPage>(`/api/admin/pairs?${qs.toString()}`);
}

function getAdminPairDetail(pairId: string): Promise<AdminPairDetail> {
  return request<AdminPairDetail>(`/api/admin/pairs/${pairId}`);
}

function getEvaluatorBalance(): Promise<EvaluatorBalanceState> {
  return request<EvaluatorBalanceState>("/api/admin/evaluator/balance");
}

// ── Experimento (Fase A) ─────────────────────────────────────────────────────

export function useAdminExperimentWinRate(
  opts?: Partial<UseQueryOptions<ExperimentWinRate, ApiError>>,
) {
  return useQuery<ExperimentWinRate, ApiError>({
    queryKey: qk.admin.experimentWinRate(),
    queryFn: () => request<ExperimentWinRate>("/api/admin/experiment/win-rate"),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

export function useAdminExperimentDimensions(
  by: DimensionBy,
  opts?: Partial<UseQueryOptions<ExperimentDimensions, ApiError>>,
) {
  return useQuery<ExperimentDimensions, ApiError>({
    queryKey: qk.admin.experimentDimensions(by),
    queryFn: () => request<ExperimentDimensions>(`/api/admin/experiment/dimensions?by=${by}`),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

// ── Recolección (Fase B) ─────────────────────────────────────────────────────

export function useAdminCollectionFunnel(
  opts?: Partial<UseQueryOptions<CollectionFunnel, ApiError>>,
) {
  return useQuery<CollectionFunnel, ApiError>({
    queryKey: qk.admin.collectionFunnel(),
    queryFn: () => request<CollectionFunnel>("/api/admin/collection/funnel"),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

export function useAdminCollectionEvaluators(
  opts?: Partial<UseQueryOptions<CollectionEvaluators, ApiError>>,
) {
  return useQuery<CollectionEvaluators, ApiError>({
    queryKey: qk.admin.collectionEvaluators(),
    queryFn: () => request<CollectionEvaluators>("/api/admin/collection/evaluators"),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

export function useAdminCollectionSurveys(
  params: { limit?: number; offset?: number } = {},
  opts?: Partial<UseQueryOptions<CollectionSurveys, ApiError>>,
) {
  const { limit = 25, offset = 0 } = params;
  return useQuery<CollectionSurveys, ApiError>({
    queryKey: qk.admin.collectionSurveys({ limit, offset }),
    queryFn: () =>
      request<CollectionSurveys>(`/api/admin/collection/surveys?limit=${limit}&offset=${offset}`),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

// ── Sistema (Fase C) ─────────────────────────────────────────────────────────

export function useAdminSystemTokens(
  days = 30,
  opts?: Partial<UseQueryOptions<SystemTokens, ApiError>>,
) {
  return useQuery<SystemTokens, ApiError>({
    queryKey: qk.admin.systemTokens(days),
    queryFn: () => request<SystemTokens>(`/api/admin/system/tokens?days=${days}`),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

export function useAdminSystemFailures(
  opts?: Partial<UseQueryOptions<SystemFailures, ApiError>>,
) {
  return useQuery<SystemFailures, ApiError>({
    queryKey: qk.admin.systemFailures(),
    queryFn: () => request<SystemFailures>("/api/admin/system/failures"),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

export function useAdminSystemLatency(
  opts?: Partial<UseQueryOptions<SystemLatency, ApiError>>,
) {
  return useQuery<SystemLatency, ApiError>({
    queryKey: qk.admin.systemLatency(),
    queryFn: () => request<SystemLatency>("/api/admin/system/latency"),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

// ── Overview / series / breakdown / endpoints / actividad ────────────────────

export function useAdminOverview(opts?: Partial<UseQueryOptions<AdminOverview, ApiError>>) {
  return useQuery<AdminOverview, ApiError>({
    queryKey: qk.admin.overview(),
    queryFn: () => getAdminOverview(),
    staleTime: THIRTY_SEC,
    ...opts,
  });
}

export function useAdminTimeseries(
  days: number,
  opts?: Partial<UseQueryOptions<AdminTimeseries, ApiError>>,
) {
  return useQuery<AdminTimeseries, ApiError>({
    queryKey: qk.admin.timeseries(days),
    queryFn: () => getAdminTimeseries(days),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

export function useAdminBreakdown(opts?: Partial<UseQueryOptions<AdminBreakdown, ApiError>>) {
  return useQuery<AdminBreakdown, ApiError>({
    queryKey: qk.admin.breakdown(),
    queryFn: () => getAdminBreakdown(),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

export function useAdminTopEndpoints(
  hours = 24,
  limit = 10,
  opts?: Partial<UseQueryOptions<AdminTopEndpoints, ApiError>>,
) {
  return useQuery<AdminTopEndpoints, ApiError>({
    queryKey: [...qk.admin.topEndpoints(), hours, limit] as const,
    queryFn: () => getAdminTopEndpoints(hours, limit),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

export function useAdminRecentActivity(
  filters: AdminActivityFilters = {},
  opts?: Partial<UseQueryOptions<AdminRecentActivity, ApiError>>,
) {
  return useQuery<AdminRecentActivity, ApiError>({
    queryKey: [...qk.admin.all(), "recent-activity", filters] as const,
    queryFn: () => getAdminRecentActivity(filters),
    staleTime: THIRTY_SEC,
    ...opts,
  });
}

export function useAdminGenerations(
  params: AdminGenerationsQuery = {},
  opts?: Partial<UseQueryOptions<AdminGenerationsPage, ApiError>>,
) {
  return useQuery<AdminGenerationsPage, ApiError>({
    queryKey: qk.admin.generations(params as Record<string, unknown>),
    queryFn: () => getAdminGenerations(params),
    ...opts,
  });
}

export function useAdminGenerationDetail(
  generationId: string,
  opts?: Partial<UseQueryOptions<AdminGenerationDetail, ApiError>>,
) {
  return useQuery<AdminGenerationDetail, ApiError>({
    queryKey: qk.admin.generationDetail(generationId),
    queryFn: () => getAdminGenerationDetail(generationId),
    enabled: Boolean(generationId),
    ...opts,
  });
}

export function useAdminUsers(
  params: AdminUsersFilters = {},
  opts?: Partial<UseQueryOptions<AdminUsersPage, ApiError>>,
) {
  return useQuery<AdminUsersPage, ApiError>({
    queryKey: [...qk.admin.all(), "users", params] as const,
    queryFn: () => getAdminUsers(params),
    ...opts,
  });
}

export function useAdminUserSummary(
  userId: string,
  opts?: Partial<UseQueryOptions<AdminUserSummary, ApiError>>,
) {
  return useQuery<AdminUserSummary, ApiError>({
    queryKey: qk.admin.userSummary(userId),
    queryFn: () => getAdminUserSummary(userId),
    enabled: Boolean(userId),
    ...opts,
  });
}

export function useAdminUserGenerations(
  userId: string,
  params: { limit?: number; offset?: number } = {},
  opts?: Partial<UseQueryOptions<MyGenerationsPage, ApiError>>,
) {
  return useQuery<MyGenerationsPage, ApiError>({
    queryKey: qk.admin.userGenerations(userId, params as Record<string, unknown>),
    queryFn: () => getAdminUserGenerations(userId, params),
    enabled: Boolean(userId),
    ...opts,
  });
}

export function useAdminPairs(
  params: { limit?: number; offset?: number } = {},
  opts?: Partial<UseQueryOptions<AdminPairsPage, ApiError>>,
) {
  return useQuery<AdminPairsPage, ApiError>({
    queryKey: qk.admin.pairs(params as Record<string, unknown>),
    queryFn: () => getAdminPairs(params),
    staleTime: FIVE_MIN,
    ...opts,
  });
}

export function useAdminPairDetail(
  pairId: string,
  opts?: Partial<UseQueryOptions<AdminPairDetail, ApiError>>,
) {
  return useQuery<AdminPairDetail, ApiError>({
    queryKey: qk.admin.pairDetail(pairId),
    queryFn: () => getAdminPairDetail(pairId),
    enabled: Boolean(pairId),
    ...opts,
  });
}

export function useEvaluatorBalance(
  opts?: Partial<UseQueryOptions<EvaluatorBalanceState, ApiError>>,
) {
  return useQuery<EvaluatorBalanceState, ApiError>({
    queryKey: qk.admin.evaluatorBalance(),
    queryFn: () => getEvaluatorBalance(),
    staleTime: THIRTY_SEC,
    ...opts,
  });
}
