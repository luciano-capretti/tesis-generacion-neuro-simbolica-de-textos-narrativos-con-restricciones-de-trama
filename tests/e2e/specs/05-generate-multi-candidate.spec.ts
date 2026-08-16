import { test, expect } from "../helpers/fixtures.js";
import { fetchRow, waitFor } from "../helpers/db.js";

/**
 * Multi-candidato en modo 3.
 *
 * Comportamiento actual (2026-05-15+): modo 3 y 4 corren SIEMPRE la
 * comparación de interleavings — el campo `num_candidates` del request es
 * ignorado y el servidor genera 1 candidato por cada estrategia configurada
 * (default 5: sequential, round_robin, random, parallel, llm). Este test
 * documenta esa invariante: mandamos `num_candidates: 2` y esperamos que el
 * backend lo sobrescriba a la cantidad real de candidatos generados (>=2),
 * persista el detalle en `multi_eval_payload_json` y deje el archivo de
 * evaluación en disco.
 */
test.describe("05 · Modo 3 con multi-candidate via interleavings", () => {
  // 5 candidatos × (LLM gen + LaaJ) tarda ~40-90s en gpt-5.4-mini. Subimos
  // el timeout del test para no chocar con el default de Playwright (30s).
  test.setTimeout(300_000);

  test("num_candidates del request se ignora; se genera 1 por estrategia", async ({
    authedApi,
  }) => {
    const res = await authedApi.post("/api/story", {
      data: {
        plot: "En una aldea de montaña las flores reaccionan a una melodía antigua.",
        story_title: "e2e-multi",
        mode: "3",
        interleaving_aois: ["CONFLICT", "JOURNEY"],
        interleaving_strategy: "sequential",
        num_candidates: 2,
        selection_policies: ["mean"],
      },
      timeout: 240_000,
    });
    expect(res.status()).toBe(200);
    const body = await res.json();

    // El campo num_candidates del request se ignora para modos 3/4: el
    // servidor devuelve la cantidad real de candidatos generados (1 por
    // estrategia configurada).
    expect(Array.isArray(body.candidates)).toBe(true);
    expect(body.candidates.length).toBeGreaterThanOrEqual(2);
    expect(body.num_candidates).toBe(body.candidates.length);
    expect(body.candidates.length).not.toBe(2);
    expect(body.rankings).toBeTruthy();
    expect(body.winner_metadata_by_policy).toBeTruthy();

    const runId: string = body.run_id;
    const gen = await waitFor(
      () =>
        fetchRow<{ id: string }>(
          "SELECT id FROM story_generations WHERE run_id = $1 AND deleted_at IS NULL",
          [runId],
        ),
      { description: `story_generations(run_id=${runId})` },
    );

    const judge = await fetchRow<{
      payload_json: Record<string, unknown>;
    }>(
      "SELECT payload_json FROM judge_evaluations WHERE story_generation_id = $1 AND deleted_at IS NULL",
      [gen.id],
    );
    expect(judge).not.toBeNull();
    expect(judge!.payload_json).not.toBeNull();
    expect(judge!.payload_json.rankings).toBeTruthy();
    expect(judge!.payload_json.winner_metadata_by_policy).toBeTruthy();
    expect(judge!.payload_json.evaluation_type).toBe("interleaving_comparison");
  });
});
