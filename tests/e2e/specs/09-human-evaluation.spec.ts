import { test, expect } from "../helpers/fixtures.js";
import { fetchRow, query, waitFor } from "../helpers/db.js";

/**
 * Evaluación humana: POST /api/human-evaluation con rúbrica debe guardar:
 *   - `human_evaluation_records` con payload_json.scores + document_snapshot_json.
 *   - Audit HUMAN_EVALUATION_SAVED.
 */
test.describe("09 · Evaluación humana con document_snapshot", () => {
  test("persiste rúbrica, document_snapshot_json y audit event", async ({
    authedApi,
  }) => {
    // 1. Generar cuento base (necesitamos un run_id real).
    const rGen = await authedApi.post("/api/story", {
      data: {
        plot: "Un niño encuentra un cofre en el altillo y decide esperar a la noche.",
        story_title: "e2e-humaneval",
        mode: "0",
      },
      timeout: 90_000,
    });
    expect(rGen.status()).toBe(200);
    const genBody = await rGen.json();
    const runId: string = genBody.run_id;

    const gen = await waitFor(
      () =>
        fetchRow<{ id: string; user_id: string }>(
          "SELECT id, user_id FROM story_generations WHERE run_id = $1 AND deleted_at IS NULL",
          [runId],
        ),
      { description: `story_generations(run_id=${runId})` },
    );

    // 2. POST de evaluación humana.
    const scores = {
      sensicality: 9,
      novelty: 7,
      pragmaticality: 8,
      desarrollo_personajes: 6,
      cierre_resolucion: 7,
    };
    const rEval = await authedApi.post("/api/human-evaluation", {
      data: {
        run_id: runId,
        mode: "0",
        model: null,
        evaluator_flow: false,
        story_source: "requerimiento",
        scores,
      },
    });
    expect(rEval.status()).toBe(200);
    const evalBody = await rEval.json();
    expect(evalBody.saved).toBe(true);
    // `path` (ruta en disco) se removió al sacar la persistencia a disco; la
    // persistencia real se verifica abajo contra human_evaluation_records.

    // 3. DB: fila con payload_json.scores y document_snapshot_json no-null.
    const record = await fetchRow<{
      user_id: string;
      run_id: string;
      payload_json: Record<string, unknown>;
      document_snapshot_json: Record<string, unknown> | null;
    }>(
      "SELECT user_id, run_id, payload_json, document_snapshot_json FROM human_evaluation_records WHERE run_id = $1 ORDER BY created_at DESC LIMIT 1",
      [runId],
    );
    expect(record).not.toBeNull();
    expect(record!.user_id).toBe(gen.user_id);
    expect(record!.run_id).toBe(runId);
    // scores se ordenan alfabéticamente en el service
    expect(record!.payload_json.scores).toEqual({
      cierre_resolucion: 7,
      desarrollo_personajes: 6,
      novelty: 7,
      pragmaticality: 8,
      sensicality: 9,
    });
    expect(record!.payload_json.average).toBeCloseTo(7.4, 1);
    expect(record!.document_snapshot_json).not.toBeNull();
    expect((record!.document_snapshot_json as any).run_id).toBe(runId);
    expect((record!.document_snapshot_json as any).body_plain).toBeTruthy();

    // 4. Audit event.
    const events = await query<{ event_type: string }>(
      "SELECT event_type FROM user_activity_events WHERE user_id = $1 AND (metadata_json->>'run_id') = $2",
      [gen.user_id, runId],
    );
    expect(events.map((e) => e.event_type)).toContain("HUMAN_EVALUATION_SAVED");
  });

  test("segunda evaluación del mismo run_id queda como la 'más reciente'", async ({
    authedApi,
  }) => {
    const rGen = await authedApi.post("/api/story", {
      data: {
        plot: "Una ventana que sólo se abre en las noches de luna.",
        story_title: "e2e-humaneval-2",
        mode: "0",
      },
      timeout: 90_000,
    });
    const runId: string = (await rGen.json()).run_id;

    const firstScores = {
      sensicality: 3,
      novelty: 3,
      pragmaticality: 3,
      desarrollo_personajes: 3,
      cierre_resolucion: 3,
    };
    await authedApi.post("/api/human-evaluation", {
      data: {
        run_id: runId,
        scores: firstScores,
        mode: "0",
        evaluator_flow: false,
      },
    });
    await new Promise((r) => setTimeout(r, 50));
    const secondScores = {
      sensicality: 9,
      novelty: 9,
      pragmaticality: 9,
      desarrollo_personajes: 9,
      cierre_resolucion: 9,
    };
    await authedApi.post("/api/human-evaluation", {
      data: {
        run_id: runId,
        scores: secondScores,
        mode: "0",
        evaluator_flow: false,
      },
    });

    const latest = await fetchRow<{ payload_json: { scores: Record<string, number> } }>(
      "SELECT payload_json FROM human_evaluation_records WHERE run_id = $1 ORDER BY created_at DESC LIMIT 1",
      [runId],
    );
    expect(latest!.payload_json.scores.sensicality).toBe(9);
  });
});
