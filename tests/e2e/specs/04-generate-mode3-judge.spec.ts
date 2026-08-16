import { test, expect } from "../helpers/fixtures.js";
import { fetchRow, waitFor } from "../helpers/db.js";

/**
 * Modo 3 (AOI-based composition). Desde 2026-05-15 (Paso 2.5) los modos 3 y 4
 * SIEMPRE corren la comparación de interleavings (1 candidato por estrategia,
 * default 5). El juez puntua todos, los rankea y devuelve el ganador como
 * `story`.
 *
 * Persistencia actual:
 *   - `judge_evaluations.payload_json` lleva el multi-eval completo
 *     (rankings + winner_metadata_by_policy).
 *   - `judge_evaluations.evaluation_json` y `multi_eval_payload_json` quedan
 *     como JSONB null para multi-candidate (las columnas se mantienen pero
 *     ya no se usan en este flow).
 *   - `story_generations.comparison_payload` lleva la lista de candidates
 *     (stripped del response_json para no triplicar el blob).
 */
test.describe("04 · Generación modo 3 (interleaving comparison)", () => {
  // 5 candidatos × (LLM gen + LaaJ) tarda ~40-90s. Subimos el timeout del
  // test para no chocar con el default de Playwright (30s).
  test.setTimeout(300_000);

  test("persiste payload_json del juez con N candidatos y disco", async ({
    authedApi,
  }) => {
    const res = await authedApi.post("/api/story", {
      data: {
        plot: "Dos hermanos desenredan un viejo mapa mientras cae la noche.",
        story_title: "e2e-mode3",
        mode: "3",
        interleaving_aois: ["CONFLICT", "JOURNEY"],
        interleaving_strategy: "sequential",
      },
      timeout: 180_000,
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.mode).toBe("3");
    expect(body.run_id).toBeTruthy();
    expect(body.judge_evaluation).toBeTruthy();
    // Modo 3 siempre devuelve multi-candidate (uno por estrategia de interleaving).
    expect(Array.isArray(body.candidates)).toBe(true);
    expect(body.candidates.length).toBeGreaterThanOrEqual(2);
    expect(body.num_candidates).toBe(body.candidates.length);

    const runId: string = body.run_id;

    const gen = await waitFor(
      () =>
        fetchRow<{ id: string; plot_schema_json: unknown }>(
          "SELECT id, plot_schema_json FROM story_generations WHERE run_id = $1 AND deleted_at IS NULL",
          [runId],
        ),
      { description: `story_generations(run_id=${runId})` },
    );
    expect(gen.plot_schema_json).not.toBeNull();

    const judge = await fetchRow<{
      payload_json: Record<string, unknown>;
      mode_id: string;
      judge_model: string | null;
    }>(
      "SELECT payload_json, mode_id, judge_model FROM judge_evaluations WHERE story_generation_id = $1 AND deleted_at IS NULL",
      [gen.id],
    );
    expect(judge).not.toBeNull();
    // Post-normalización: el detalle del juez (multi-candidate) vive en payload_json.
    expect(judge!.payload_json).not.toBeNull();
    expect(judge!.payload_json.rankings).toBeTruthy();
    expect(judge!.payload_json.winner_metadata_by_policy).toBeTruthy();
    expect(judge!.mode_id).toBe("3");
  });
});
