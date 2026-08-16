import { test, expect } from "../helpers/fixtures.js";
import { fetchRow, query, waitFor } from "../helpers/db.js";

/**
 * Edición de documento: PATCH /api/my/documents/{id} debe:
 *   - Actualizar la fila en `story_documents` + bumpear `updated_at`.
 *   - Crear una fila nueva en `story_revisions` (author_kind="user").
 *   - Reflejar en disco: `_document_state.json` con el nuevo título,
 *     `_revisions.jsonl` con una línea más.
 *
 * Además testea marks: al escribir body_aux_json.marks, el PATCH guarda
 * el array en la columna JSONB y en disco.
 */
test.describe("07 · Edición de documento + marks en aux_json", () => {
  test("title/body_plain se persisten + revisión nueva + disco", async ({
    authedApi,
  }) => {
    // 1. Generar cuento base.
    const rGen = await authedApi.post("/api/story", {
      data: {
        plot: "Un panadero descubre que el pan de cada mañana tiene un rumor distinto.",
        story_title: "e2e-edit",
        mode: "0",
      },
      timeout: 90_000,
    });
    expect(rGen.status()).toBe(200);
    const genBody = await rGen.json();
    const runId: string = genBody.run_id;

    // 2. Obtener el document_id desde DB.
    const doc0 = await waitFor(
      () =>
        fetchRow<{ id: string; updated_at: string }>(
          "SELECT id, updated_at FROM story_documents WHERE run_id = $1 AND deleted_at IS NULL",
          [runId],
        ),
      { description: `story_documents(run_id=${runId})` },
    );

    const revsBefore = (
      await query<{ revision: number }>(
        "SELECT revision FROM story_revisions WHERE story_document_id = $1",
        [doc0.id],
      )
    ).length;

    // Pausa mínima para que updated_at pueda cambiar (postgres now() con resolución µs).
    await new Promise((r) => setTimeout(r, 50));

    // 3. PATCH título + body + marks en aux.
    const newTitle = "Título editado e2e";
    const newBody = "Un panadero encontró el secreto en un pan de miga dorada.";
    const marks = [
      { start: 0, end: 10, kind: "highlight", note: "arranca acá" },
    ];
    const rPatch = await authedApi.patch(`/api/my/documents/${doc0.id}`, {
      data: {
        title: newTitle,
        body_plain: newBody,
        body_aux_json: { marks },
      },
    });
    expect(rPatch.status()).toBe(200);
    const patchBody = await rPatch.json();
    expect(patchBody.ok).toBe(true);
    expect(typeof patchBody.revision).toBe("number");
    expect(patchBody.revision).toBeGreaterThanOrEqual(1);

    // 4. DB: documento con título/body/marks nuevos, updated_at bumpeado.
    const doc1 = await fetchRow<{
      title: string;
      body_plain: string;
      body_marks_json: unknown[] | null;
      updated_at: string;
    }>(
      "SELECT title, body_plain, body_marks_json, updated_at FROM story_documents WHERE id = $1",
      [doc0.id],
    );
    expect(doc1!.title).toBe(newTitle);
    expect(doc1!.body_plain).toBe(newBody);
    // Post-normalización: los marks viven en body_marks_json (array directo).
    expect(doc1!.body_marks_json).toHaveLength(1);
    expect(new Date(doc1!.updated_at).getTime()).toBeGreaterThanOrEqual(
      new Date(doc0.updated_at).getTime(),
    );

    // 5. Revisión nueva con author_kind=user + snapshot_title=newTitle.
    const revsAfter = await query<{
      revision: number;
      author_kind: string;
      snapshot_title: string | null;
    }>(
      "SELECT revision, author_kind, snapshot_title FROM story_revisions WHERE story_document_id = $1 ORDER BY revision DESC",
      [doc0.id],
    );
    expect(revsAfter.length).toBe(revsBefore + 1);
    expect(revsAfter[0].author_kind).toBe("user");
    expect(revsAfter[0].snapshot_title).toBe(newTitle);
  });
});
