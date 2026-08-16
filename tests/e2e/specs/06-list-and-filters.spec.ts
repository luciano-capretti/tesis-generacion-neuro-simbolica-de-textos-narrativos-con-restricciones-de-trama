import { test, expect } from "../helpers/fixtures.js";

/**
 * Listado `GET /api/my/generations` con filtros (q, mode_id, limit/offset, order).
 * Genera 2 cuentos, después valida que el user los ve filtrados correctamente.
 *
 * Nota: el filtro `q` busca dentro del texto generado (no en la trama input),
 * así que no podemos usar un token arbitrario en la trama y esperar que esté
 * en la salida del LLM. Los asserts de `q` se limitan a:
 *   - query con string que sabemos no está en ningún cuento → 0 resultados.
 *   - query vacía → todos los cuentos.
 */
test.describe("06 · Listado y filtros de /api/my/generations", () => {
  test("lista, filtros por mode y paginación", async ({ authedApi }) => {
    const gen1 = await authedApi.post("/api/story", {
      data: {
        plot: "Un aprendiz cuida las flores de un jardín abandonado.",
        story_title: "e2e-list-1",
        mode: "0",
      },
      timeout: 90_000,
    });
    expect(gen1.status()).toBe(200);

    const gen2 = await authedApi.post("/api/story", {
      data: {
        plot: "Un gato negro cruza el pueblo al amanecer.",
        story_title: "e2e-list-2",
        mode: "0",
      },
      timeout: 90_000,
    });
    expect(gen2.status()).toBe(200);

    // Lista completa del user: ambos.
    const rAll = await authedApi.get("/api/my/generations?limit=50");
    expect(rAll.status()).toBe(200);
    const all = await rAll.json();
    expect(all.total).toBeGreaterThanOrEqual(2);
    expect(all.items.length).toBeGreaterThanOrEqual(2);

    // Filtro por q con string que garantizadamente no está → 0.
    const rQEmpty = await authedApi.get(
      "/api/my/generations?q=zzzzzneverfoundinastorybymistake",
    );
    expect(rQEmpty.status()).toBe(200);
    expect((await rQEmpty.json()).total).toBe(0);

    // Filtro por mode_id=0 → todos los items del user.
    const rMode = await authedApi.get("/api/my/generations?mode_id=0");
    expect(rMode.status()).toBe(200);
    const mJson = await rMode.json();
    expect(mJson.total).toBeGreaterThanOrEqual(2);
    for (const item of mJson.items) {
      expect(item.mode_id).toBe("0");
    }

    // Paginación: limit=1 offset=0 → 1 item, total se conserva.
    const rP1 = await authedApi.get("/api/my/generations?limit=1&offset=0");
    const p1 = await rP1.json();
    expect(p1.items.length).toBe(1);
    expect(p1.limit).toBe(1);
    expect(p1.offset).toBe(0);
    expect(p1.total).toBeGreaterThanOrEqual(2);

    const rP2 = await authedApi.get("/api/my/generations?limit=1&offset=1");
    const p2 = await rP2.json();
    expect(p2.items.length).toBe(1);
    // Distinto de la primera página
    expect(p2.items[0].id).not.toBe(p1.items[0].id);
  });

  test("/api/my/generations/modes lista los modos usados por el user", async ({
    authedApi,
  }) => {
    await authedApi.post("/api/story", {
      data: {
        plot: "Cuento simple para verificar el listado de modos.",
        story_title: "e2e-modes",
        mode: "0",
      },
      timeout: 90_000,
    });
    const r = await authedApi.get("/api/my/generations/modes");
    expect(r.status()).toBe(200);
    const body = await r.json();
    // El endpoint devuelve { items: ["0", ...] }.
    expect(Array.isArray(body.items)).toBe(true);
    expect(body.items).toContain("0");
  });
});
