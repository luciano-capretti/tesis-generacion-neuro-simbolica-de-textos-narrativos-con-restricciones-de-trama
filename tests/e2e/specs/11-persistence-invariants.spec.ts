import { test, expect } from "../helpers/fixtures.js";
import { query } from "../helpers/db.js";

/**
 * Invariantes cross-tabla que la app debe mantener después de cualquier flujo.
 * Corre sin fixtures de auth (no toca la app) — sólo lee la DB y valida
 * relaciones.
 *
 * Este spec es el "smoke final": si los anteriores dejaron el estado limpio,
 * acá pasa en verde.
 */
test.describe("11 · Invariantes de persistencia", () => {
  test("story_features vs story_generations: sin huérfanos", async () => {
    const orphans = await query(
      `SELECT sf.id FROM story_features sf
       LEFT JOIN story_generations sg ON sg.id = sf.story_generation_id
       WHERE sg.id IS NULL`,
    );
    expect(orphans.length).toBe(0);
  });

  test("judge_evaluations vs story_generations: sin huérfanos", async () => {
    const orphans = await query(
      `SELECT je.id FROM judge_evaluations je
       LEFT JOIN story_generations sg ON sg.id = je.story_generation_id
       WHERE sg.id IS NULL`,
    );
    expect(orphans.length).toBe(0);
  });

  test("story_features.payload_json conserva el story_id del run", async () => {
    // La DB es la fuente de verdad (no hay artefactos en disco): para un subset
    // reciente, el audit trail en payload_json debe referenciar el run.
    const rows = await query<{ run_id: string; payload_json: { story_id?: string } }>(
      `SELECT run_id, payload_json
       FROM story_features
       WHERE deleted_at IS NULL
       ORDER BY created_at DESC LIMIT 5`,
    );
    for (const row of rows) {
      expect(row.payload_json.story_id).toBe(row.run_id);
    }
  });

  test("human_evaluation_records.document_snapshot_json contiene el run_id correcto", async () => {
    const rows = await query<{
      run_id: string;
      document_snapshot_json: { run_id?: string } | null;
    }>(
      `SELECT run_id, document_snapshot_json
       FROM human_evaluation_records
       WHERE document_snapshot_json IS NOT NULL
         AND deleted_at IS NULL
       ORDER BY created_at DESC LIMIT 10`,
    );
    for (const row of rows) {
      expect(row.document_snapshot_json?.run_id).toBe(row.run_id);
    }
  });

  test("no existen users duplicados vivos con mismo email (unique parcial)", async () => {
    const dupes = await query<{ email: string; count: number }>(
      `SELECT email, count(*)::int AS count
       FROM users
       WHERE deleted_at IS NULL
       GROUP BY email
       HAVING count(*) > 1`,
    );
    expect(dupes).toEqual([]);
  });
});
