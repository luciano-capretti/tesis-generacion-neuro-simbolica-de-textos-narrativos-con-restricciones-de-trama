import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { ApiError, request } from "./client";
import { server } from "@/test/server";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · api client
// ─────────────────────────────────────────────────────────────────────────────

describe("api/client.request", () => {
  it("devuelve el body parseado en 200", async () => {
    server.use(http.get("/api/ping", () => HttpResponse.json({ ok: true })));
    const data = await request<{ ok: boolean }>("/api/ping");
    expect(data).toEqual({ ok: true });
  });

  it("lanza ApiError con detail del body en 4xx", async () => {
    server.use(
      http.get("/api/bad", () => HttpResponse.json({ detail: "credenciales invalidas" }, { status: 401 })),
    );
    await expect(request("/api/bad")).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      detail: "credenciales invalidas",
    });
  });

  it("lanza ApiError con statusText fallback en 5xx sin body", async () => {
    server.use(http.get("/api/boom", () => new HttpResponse(null, { status: 500 })));
    try {
      await request("/api/boom");
      expect.fail("debio lanzar");
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(500);
    }
  });
});
