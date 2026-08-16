import { test, expect } from "../helpers/fixtures.js";
import { uniqueEmail } from "../helpers/auth.js";
import { query, rowCount } from "../helpers/db.js";

/**
 * Soft-delete end-to-end: no hay endpoint DELETE, se simula con un UPDATE
 * directo a la DB (que es como lo haría un admin). Valida que:
 *   - El user "borrado" no puede loguear.
 *   - El mismo email se puede re-registrar (unique parcial sólo sobre vivos).
 *   - Las generaciones del user viejo siguen existiendo (no cascadean).
 *   - El user nuevo no ve las generaciones del viejo.
 */
test.describe("10 · Soft-delete de usuario y reutilización de email", () => {
  test("soft-delete de user A → mail X libre → user B con el mismo mail", async ({
    request,
  }) => {
    const email = uniqueEmail("softdel");
    const passA = "UserAPass12345!";
    const passB = "UserBPass67890!";

    // A. Registro + login user A.
    expect(
      (
        await request.post("/api/auth/register", {
          data: { email, password: passA, display_name: "UserA" },
        })
      ).status(),
    ).toBe(201);
    expect(
      (
        await request.post("/api/auth/login", {
          data: { email, password: passA },
        })
      ).status(),
    ).toBe(200);

    // A genera un cuento.
    const rGen = await request.post("/api/story", {
      data: {
        plot: "Un viejo profesor escribe cartas para el futuro.",
        story_title: "e2e-softdel",
        mode: "0",
      },
      timeout: 90_000,
    });
    expect(rGen.status()).toBe(200);
    const runIdA = (await rGen.json()).run_id as string;

    const userAId = (
      await query<{ id: string }>("SELECT id FROM users WHERE email = $1", [email])
    )[0].id;

    // Logout para limpiar cookie.
    await request.post("/api/auth/logout");

    // B. Soft-delete manual del user A.
    await query("UPDATE users SET deleted_at = now() WHERE id = $1", [userAId]);

    // C. Login con user A ya no funciona → 401.
    const rLoginA = await request.post("/api/auth/login", {
      data: { email, password: passA },
    });
    expect(rLoginA.status()).toBe(401);

    // D. Registro con el mismo email (user B) → 201.
    const rRegB = await request.post("/api/auth/register", {
      data: { email, password: passB, display_name: "UserB" },
    });
    expect(rRegB.status()).toBe(201);

    // DB: 2 filas (una soft-deleted, una viva).
    const counts = await query<{ alive: string; deleted: string }>(
      "SELECT count(*) FILTER (WHERE deleted_at IS NULL)::text AS alive, count(*) FILTER (WHERE deleted_at IS NOT NULL)::text AS deleted FROM users WHERE email = $1",
      [email],
    );
    expect(Number(counts[0].alive)).toBe(1);
    expect(Number(counts[0].deleted)).toBe(1);

    // E. Login user B funciona.
    const rLoginB = await request.post("/api/auth/login", {
      data: { email, password: passB },
    });
    expect(rLoginB.status()).toBe(200);

    // F. User B no ve las generaciones del user A.
    const rList = await request.get("/api/my/generations?limit=50");
    const list = await rList.json();
    const hasRunA = (list.items as Array<{ run_id: string }>).some(
      (x) => x.run_id === runIdA,
    );
    expect(hasRunA).toBe(false);

    // G. La generación de A sigue existiendo en DB.
    const stillThere = await rowCount(
      "story_generations",
      "run_id = $1 AND user_id = $2 AND deleted_at IS NULL",
      [runIdA, userAId],
    );
    expect(stillThere).toBe(1);
  });
});
