import type { QueryKey } from "@tanstack/react-query";

// ─────────────────────────────────────────────────────────────────────────────
// QUERY KEYS · factory tipada
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Query keys factory tipadas para TanStack Query.
 *
 * Cada dominio expone funciones que devuelven una key `readonly` con tipo
 * literal. Las invalidaciones se hacen contra prefijos (p.ej.
 * `qc.invalidateQueries({ queryKey: qk.stories.all() })` invalida list+detail).
 *
 * Si un endpoint nuevo no aparece aca, NO lo agregues inline en el hook —
 * agregarlo aca y consumirlo. Single source of truth.
 */
export const qk = {
  auth: {
    me: () => ["auth", "me"] as const,
    registration: () => ["auth", "registration"] as const,
  },

  options: {
    all: () => ["options"] as const,
    modes: () => ["options", "modes"] as const,
    aois: () => ["options", "aois"] as const,
    presets: () => ["options", "presets"] as const,
    experiments: () => ["options", "experiments"] as const,
  },

  stories: {
    all: () => ["stories"] as const,
    list: (filters?: Record<string, unknown>) => ["stories", "list", filters ?? {}] as const,
    detail: (id: string) => ["stories", "detail", id] as const,
    revisions: (id: string) => ["stories", "detail", id, "revisions"] as const,
    counters: () => ["stories", "counters"] as const,
    stats: () => ["stories", "stats"] as const,
  },

  evaluator: {
    all: () => ["evaluator"] as const,
    presets: () => ["evaluator", "presets"] as const,
    nextPreset: () => ["evaluator", "presets", "next"] as const,
    pair: (presetId: string) => ["evaluator", "pair", presetId] as const,
  },

  evaluation: {
    all: () => ["evaluation"] as const,
  },

  admin: {
    all: () => ["admin"] as const,
    overview: () => ["admin", "overview"] as const,
    timeseries: (days: number) => ["admin", "timeseries", days] as const,
    breakdown: () => ["admin", "breakdown"] as const,
    experimentWinRate: () => ["admin", "experiment", "win-rate"] as const,
    experimentDimensions: (by: string) => ["admin", "experiment", "dimensions", by] as const,
    collectionFunnel: () => ["admin", "collection", "funnel"] as const,
    collectionEvaluators: () => ["admin", "collection", "evaluators"] as const,
    collectionSurveys: (filters?: Record<string, unknown>) =>
      ["admin", "collection", "surveys", filters ?? {}] as const,
    systemTokens: (days: number) => ["admin", "system", "tokens", days] as const,
    systemFailures: () => ["admin", "system", "failures"] as const,
    systemLatency: () => ["admin", "system", "latency"] as const,
    topEndpoints: () => ["admin", "top-endpoints"] as const,
    generations: (filters?: Record<string, unknown>) =>
      ["admin", "generations", filters ?? {}] as const,
    generationDetail: (id: string) => ["admin", "generations", id] as const,
    userSummary: (id: string) => ["admin", "users", id, "summary"] as const,
    userGenerations: (id: string, filters?: Record<string, unknown>) =>
      ["admin", "users", id, "generations", filters ?? {}] as const,
    pairs: (filters?: Record<string, unknown>) =>
      ["admin", "pairs", filters ?? {}] as const,
    pairDetail: (id: string) => ["admin", "pairs", id] as const,
    evaluatorBalance: () => ["admin", "evaluator-balance"] as const,
  },
} as const;

// Predicados reutilizables para setQueriesData/getQueriesData. Necesarios
// cuando un prefix de `qk` matchea queries de shapes distintos (p.ej.
// `qk.stories.all()` arrastra detail/counters/stats ademas de list).
export const qkFilters = {
  storiesLists: {
    predicate: (q: { queryKey: QueryKey }) =>
      q.queryKey[0] === "stories" && q.queryKey[1] === "list",
  },
} as const;
