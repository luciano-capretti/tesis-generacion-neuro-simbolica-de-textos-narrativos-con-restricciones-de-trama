import pg from "pg";

/**
 * Cliente Postgres compartido. Levanta un único pool y lo reusa en toda la
 * corrida. Los tests abren pool al arrancar y lo cierran en afterAll.
 */
const { Pool } = pg;

const pool = new Pool({
  host: process.env.E2E_DB_HOST ?? "localhost",
  port: Number(process.env.E2E_DB_PORT ?? 5432),
  user: process.env.E2E_DB_USER ?? "tesis",
  password: process.env.E2E_DB_PASSWORD ?? "tesis",
  database: process.env.E2E_DB_NAME ?? "tesis",
  max: 4,
});

export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const { rows } = await pool.query(sql, params);
  return rows as T[];
}

export async function rowCount(
  table: string,
  where: string = "TRUE",
  params: unknown[] = [],
): Promise<number> {
  const rows = await query<{ count: string }>(
    `SELECT count(*)::text AS count FROM ${table} WHERE ${where}`,
    params,
  );
  return Number(rows[0]?.count ?? 0);
}

export async function fetchRow<T extends Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function closePool(): Promise<void> {
  await pool.end();
}

/** Retry hasta que `fn()` devuelva truthy o se agote el timeout. */
export async function waitFor<T>(
  fn: () => Promise<T | undefined | null | false>,
  { timeoutMs = 10_000, intervalMs = 250, description = "condition" } = {},
): Promise<T> {
  const started = Date.now();
  let lastErr: unknown = null;
  while (Date.now() - started < timeoutMs) {
    try {
      const v = await fn();
      if (v) return v as T;
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(
    `waitFor timeout (${timeoutMs}ms) esperando: ${description}. Último error: ${String(lastErr)}`,
  );
}
