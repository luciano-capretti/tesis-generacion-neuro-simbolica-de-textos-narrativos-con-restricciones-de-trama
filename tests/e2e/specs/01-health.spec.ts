import { test, expect } from "../helpers/fixtures.js";

test.describe("01 · Healthcheck", () => {
  test("GET /api/health devuelve 200 con status ok y metadata", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.db).toBe("ok");
    expect(typeof body.version).toBe("string");
    expect(typeof body.commit).toBe("string");
  });
});
