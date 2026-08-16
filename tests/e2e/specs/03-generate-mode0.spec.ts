import { test, expect } from "../helpers/fixtures.js";
import { fetchRow, query, rowCount, waitFor } from "../helpers/db.js";

/**
 * Modo 0: generación directa. Desde 2026-05-15 (Paso 2.5) el LaaJ corre para
 * los 5 modos, no sólo los avanzados. Verifica que se pueblen:
 *   story_generations + story_documents + story_revisions + story_features
 *   + judge_evaluations (1 fila, single-candidate) + audit.
 */
test.describe("03 · Generación modo 0 (sin judge)", () => {
  test("genera, persiste en DB y en disco (doble escritura)", async ({ authedApi }) => {
    const res = await authedApi.post("/api/story", {
      data: {
        plot: "Un aprendiz encuentra un mapa que respira al compás de la música.",
        story_title: "e2e-mode0",
        mode: "0",
      },
      timeout: 90_000,
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(typeof body.run_id).toBe("string");
    expect(body.mode).toBe("0");
    expect(typeof body.story).toBe("string");
    expect((body.story as string).length).toBeGreaterThan(20);
    // `persisted` se removió del response en un refactor previo; la persistencia
    // se verifica abajo contra la DB (story_generations + documents + features).

    const runId: string = body.run_id;

    // DB: story_generations
    const gen = await waitFor(
      () =>
        fetchRow<{
          id: string;
          user_id: string;
          run_id: string;
          mode_id: string;
          story_text: string;
        }>(
          "SELECT id, user_id, run_id, mode_id, story_text FROM story_generations WHERE run_id = $1 AND deleted_at IS NULL",
          [runId],
        ),
      { description: `story_generations(run_id=${runId})` },
    );
    expect(gen.mode_id).toBe("0");
    expect(gen.story_text).toBeTruthy();

    // DB: story_documents
    const doc = await fetchRow<{
      id: string;
      source_generation_id: string;
      body_plain: string;
      editor_schema_version: number;
    }>(
      "SELECT id, source_generation_id, body_plain, editor_schema_version FROM story_documents WHERE run_id = $1 AND deleted_at IS NULL",
      [runId],
    );
    expect(doc).not.toBeNull();
    expect(doc!.source_generation_id).toBe(gen.id);
    expect(doc!.body_plain).toBeTruthy();

    // DB: story_revisions (revision 0, author_kind=system)
    const revs = await query<{
      revision: number;
      author_kind: string;
      snapshot_title: string | null;
    }>(
      "SELECT revision, author_kind, snapshot_title FROM story_revisions WHERE story_document_id = $1 ORDER BY revision",
      [doc!.id],
    );
    expect(revs.length).toBeGreaterThanOrEqual(1);
    expect(revs[0].revision).toBe(0);
    expect(revs[0].author_kind).toBe("system");

    // DB: story_features con columnas tipadas
    const feat = await fetchRow<{
      run_id: string;
      title: string | null;
      genre: string | null;
      aoi_names: string[] | null;
      payload_json: Record<string, unknown>;
    }>(
      "SELECT run_id, title, genre, aoi_names, payload_json FROM story_features WHERE story_generation_id = $1 AND deleted_at IS NULL",
      [gen.id],
    );
    expect(feat).not.toBeNull();
    expect(feat!.run_id).toBe(runId);
    expect(feat!.payload_json).toMatchObject({ story_id: runId });
    // Array JSONB: pg devuelve array nativo
    expect(Array.isArray(feat!.aoi_names)).toBe(true);

    // DB: modo 0 tiene judge (decisión 2026-05-15, Paso 2.5: LaaJ para los 5 modos).
    // Single-candidate: el detalle vive en payload_json.evaluation.
    const judge = await fetchRow<{
      payload_json: Record<string, unknown>;
      mode_id: string;
    }>(
      "SELECT payload_json, mode_id FROM judge_evaluations WHERE story_generation_id = $1 AND deleted_at IS NULL",
      [gen.id],
    );
    expect(judge).not.toBeNull();
    // Post-normalización: el detalle del juez vive en payload_json. Single-candidate
    // (mode 0) trae la evaluación directa en `evaluation`.
    expect(judge!.payload_json).not.toBeNull();
    expect(judge!.payload_json.evaluation).toBeTruthy();
    expect(judge!.mode_id).toBe("0");

    // DB: audit events
    const eventTypes = (
      await query<{ event_type: string }>(
        "SELECT event_type FROM user_activity_events WHERE user_id = $1 AND (metadata_json->>'run_id') = $2",
        [gen.user_id, runId],
      )
    ).map((r) => r.event_type);
    expect(eventTypes).toContain("STORY_GENERATION_SUBMITTED");
    expect(eventTypes).toContain("STORY_GENERATION_COMPLETED");
  });
});
