// Tipos, constantes y helpers puros del Dashboard admin.
// Extraidos verbatim de pages/Admin.tsx en el split del PR FE-8 para
// que index.tsx + parts/* compartan el mismo vocabulario sin ciclos.

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · shared
// ─────────────────────────────────────────────────────────────────────────────

export type RangeKey = "1d" | "2d" | "4d" | "7d" | "30d" | "90d";

export const RANGE_OPTIONS: RangeKey[] = ["1d", "2d", "4d", "7d", "30d", "90d"];

export const RANGE_DAYS: Record<RangeKey, number> = {
  "1d": 1,
  "2d": 2,
  "4d": 4,
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

export const PAGE_SIZE = 25;
export const POLL_INTERVAL_MS = 10_000;

// Nav cuadrado del handoff (`.ad-tab`): override del primitive `Tabs` (pill
// `rounded-full`) para los segmented controls del admin — fila plana de chips
// mono-uppercase, activo `bg-ink` (sólido) sin sombra. Compartido por la barra
// de secciones, el selector de rango y el toggle de agrupación de Experimento.
export const NAV_LIST = "h-auto gap-1 rounded-none border-0 bg-transparent p-0 shadow-none";
export const NAV_TRIGGER =
  "gap-2 rounded-sm px-3 py-1.75 font-mono text-xs tracking-widest uppercase data-[state=active]:bg-ink data-[state=active]:text-bg data-[state=active]:shadow-none";

// Tratamiento de tablas del admin (handoff 3.3/3.4): header sobre `bg-sunk` con
// borde inferior fuerte (`ink`) para contraste en dark, filas con zebra sutil.
// Los números van `tnum text-right` por celda.
export const TABLE_HEAD_ROW = "border-ink bg-bg-sunk hover:bg-bg-sunk";
export const TABLE_HEAD_CELL = "font-mono text-xs tracking-wider text-ink-mute uppercase";
export const TABLE_ZEBRA = "[&>tr:nth-child(even)]:bg-bg-sunk";

export const METHOD_OPTIONS = ["GET", "POST", "PATCH", "PUT", "DELETE"] as const;
export const STATUS_OPTIONS = ["2xx", "3xx", "4xx", "5xx", "error"] as const;
export type StatusClass = (typeof STATUS_OPTIONS)[number];
export type RoleFilter = "all" | "admin" | "user";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function formatShortDate(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  // Locale `undefined` = runtime default (el que use el browser o el
  // que exponga react-i18next via document.documentElement.lang).
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export function mergeSeries(
  gen: { date: string; count: number }[],
  he: { date: string; count: number }[],
  je: { date: string; count: number }[],
): { date: string; generaciones: number; evaluaciones: number }[] {
  const byDate: Record<string, { generaciones: number; evaluaciones: number }> = {};
  for (const p of gen) byDate[p.date] = { generaciones: p.count, evaluaciones: 0 };
  for (const p of he) {
    byDate[p.date] = {
      generaciones: byDate[p.date]?.generaciones ?? 0,
      evaluaciones: (byDate[p.date]?.evaluaciones ?? 0) + p.count,
    };
  }
  for (const p of je) {
    byDate[p.date] = {
      generaciones: byDate[p.date]?.generaciones ?? 0,
      evaluaciones: (byDate[p.date]?.evaluaciones ?? 0) + p.count,
    };
  }
  return Object.entries(byDate)
    .map(([date, v]) => ({ date, ...v }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Si el path es `/api/my/generations/<uuid>/...`, devuelve el id para
 * linkear a /mis-generaciones/<id>. Null si no matchea.
 */
export function extractGenerationIdFromPath(path: string): string | null {
  const m = path.match(/^\/api\/my\/generations\/([^/]+)/);
  if (!m) return null;
  const candidate = m[1];
  return UUID_RE.test(candidate) ? candidate : null;
}
