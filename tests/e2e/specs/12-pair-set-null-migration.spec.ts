import { test, expect } from "../helpers/fixtures.js";
import { query } from "../helpers/db.js";

/**
 * Verifica la migracion 0012 (SET NULL + indice is_evaluated) reconciliada con
 * el CHECK `ck_story_pairs_both_or_neither` que agrego la 0022.
 *
 * No corre el flow del admin (requiere auth con cuenta real). En su lugar,
 * inspecciona pg_catalog para confirmar el schema y hace un test a nivel DB.
 *
 * Nota sobre el invariante actual: las FKs story_pairs.story_a/b_id son
 * ON DELETE SET NULL (0012), pero la 0022 agrego CHECK ((story_a_id IS NULL) =
 * (story_b_id IS NULL)). Postgres aplica el SET NULL FK por lado, asi que borrar
 * un story_generation referenciado por un par produce un estado intermedio
 * medio-NULL que viola el CHECK -> el DELETE se rechaza. Resultado: el par queda
 * protegido (ni se borra en cascada ni queda medio-fantasma); el SET NULL de
 * 0012 quedo de facto superado por el CHECK mas estricto de 0022.
 */
test.describe("12 · Migracion 0012 SET NULL + indice", () => {
  test("FKs story_pairs.story_a/b_id usan ON DELETE SET NULL", async () => {
    const rows = await query<{ conname: string; confdeltype: string }>(
      `SELECT conname, confdeltype
         FROM pg_constraint
        WHERE conname IN (
          'story_pairs_story_a_id_fkey',
          'story_pairs_story_b_id_fkey'
        )`,
    );
    expect(rows.length).toBe(2);
    for (const r of rows) {
      // 'n' = SET NULL en pg_constraint.confdeltype.
      expect(r.confdeltype).toBe("n");
    }
  });

  test("existe el indice ix_story_pairs_is_evaluated", async () => {
    const rows = await query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes
        WHERE tablename = 'story_pairs'
          AND indexname = 'ix_story_pairs_is_evaluated'`,
    );
    expect(rows.length).toBe(1);
  });

  test("borrar story_generation de un par lo rechaza el CHECK (no CASCADE, no medio-NULL)", async () => {
    // Un par real referencia dos stories distintas.
    const gens = await query<{ id: string }>(
      `INSERT INTO story_generations
         (id, run_id, request_json, llm_response_json, story_text, mode_id, source)
       VALUES
         (gen_random_uuid(), 'e2e-test-12a-' || gen_random_uuid()::text,
          '{}'::jsonb, '{}'::jsonb, 'texto-test-12-a', '0', 'evaluator_public'),
         (gen_random_uuid(), 'e2e-test-12b-' || gen_random_uuid()::text,
          '{}'::jsonb, '{}'::jsonb, 'texto-test-12-b', '3', 'evaluator_public')
       RETURNING id`,
    );
    const [genAId, genBId] = gens.map((g) => g.id);

    const [pair] = await query<{ id: string }>(
      `INSERT INTO story_pairs
         (id, preset_id, pair_type, story_a_id, story_b_id, a_mode, b_mode)
       VALUES (gen_random_uuid(), 'test-preset-12', '0v3', $1, $2, '0', '3')
       RETURNING id`,
      [genAId, genBId],
    );
    const pairId = pair.id;

    try {
      // Borrar una de las stories del par: el SET NULL FK dejaria el par
      // medio-NULL, que el CHECK both_or_neither rechaza -> el DELETE falla.
      await expect(
        query(`DELETE FROM story_generations WHERE id = $1`, [genAId]),
      ).rejects.toThrow(/ck_story_pairs_both_or_neither/);

      // El par sigue intacto (ni CASCADE ni medio-fantasma).
      const survived = await query<{
        story_a_id: string | null;
        story_b_id: string | null;
      }>(`SELECT story_a_id, story_b_id FROM story_pairs WHERE id = $1`, [pairId]);
      expect(survived.length).toBe(1);
      expect(survived[0].story_a_id).toBe(genAId);
      expect(survived[0].story_b_id).toBe(genBId);
    } finally {
      // Borrar el par primero libera las FKs y deja borrar las stories.
      await query(`DELETE FROM story_pairs WHERE id = $1`, [pairId]);
      await query(`DELETE FROM story_generations WHERE id = ANY($1)`, [[genAId, genBId]]);
    }
  });
});
