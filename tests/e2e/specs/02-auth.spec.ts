import { test, expect } from "../helpers/fixtures.js";
import { uniqueEmail } from "../helpers/auth.js";
import { fetchRow, query, rowCount } from "../helpers/db.js";

test.describe("02 · Auth", () => {
  test("registro, duplicado, login válido/inválido, cookie, /me, logout", async ({
    request,
  }) => {
    const email = uniqueEmail("auth");
    const password = "Auth12345e2e!";
    const displayName = "Auth E2E";

    // 1. Registro nuevo → 201
    const r1 = await request.post("/api/auth/register", {
      data: { email, password, display_name: displayName },
    });
    expect(r1.status()).toBe(201);
    expect(await r1.json()).toEqual({ ok: true });

    // DB: existe la fila, password_hash es argon2 (nunca plain).
    const userRow = await fetchRow<{
      id: string;
      email: string;
      password_hash: string;
      deleted_at: string | null;
    }>("SELECT id, email, password_hash, deleted_at FROM users WHERE email = $1", [
      email,
    ]);
    expect(userRow).not.toBeNull();
    expect(userRow!.deleted_at).toBeNull();
    expect(userRow!.password_hash.startsWith("$argon2")).toBe(true);
    expect(userRow!.password_hash.includes(password)).toBe(false);

    // 2. Registro duplicado → 409 idempotente sobre la fila existente.
    const r2 = await request.post("/api/auth/register", {
      data: { email, password, display_name: "otro" },
    });
    expect(r2.status()).toBe(409);
    const countAfter = await rowCount("users", "email = $1", [email]);
    expect(countAfter).toBe(1);

    // 3. Login password incorrecta → 401
    const rBadPass = await request.post("/api/auth/login", {
      data: { email, password: "incorrect-pass-1234" },
    });
    expect(rBadPass.status()).toBe(401);

    // 4. Login correcto → 200 + cookie HttpOnly SameSite=lax
    const rLogin = await request.post("/api/auth/login", {
      data: { email, password },
    });
    expect(rLogin.status()).toBe(200);
    const setCookie = (rLogin.headers() as Record<string, string>)["set-cookie"] ?? "";
    expect(setCookie).toMatch(/tesis_session=/);
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/SameSite=[Ll]ax/);

    // 5. Cookie autentica /api/me
    const rMe = await request.get("/api/me");
    expect(rMe.status()).toBe(200);
    const me = await rMe.json();
    expect(me.email).toBe(email);
    expect(me.display_name).toBe(displayName);

    // DB: hay sesión activa
    const sessionsBefore = await rowCount("sessions", "user_id = $1", [
      userRow!.id,
    ]);
    expect(sessionsBefore).toBeGreaterThan(0);

    // 6. Logout → cookie se borra y la sesión se borra físicamente.
    const rLogout = await request.post("/api/auth/logout");
    expect(rLogout.status()).toBe(200);
    const sessionsAfter = await rowCount("sessions", "user_id = $1", [userRow!.id]);
    expect(sessionsAfter).toBe(0);
  });

  test("4 registros concurrentes con el mismo email → 1 user, 3 × 409", async ({
    request,
  }) => {
    const email = uniqueEmail("race");
    const password = "Race12345e2e!";
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        request.post("/api/auth/register", {
          data: { email, password, display_name: "R" },
        }),
      ),
    );
    const statuses = results.map((r) => r.status()).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(3);

    const total = await rowCount("users", "email = $1", [email]);
    expect(total).toBe(1);
  });
});
