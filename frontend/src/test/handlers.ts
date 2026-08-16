import { http, HttpResponse } from "msw";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · handlers MSW
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Handlers MSW por default. Cada test puede override-ar con
 * `server.use(...)` para casos 4xx/5xx puntuales.
 */
export const handlers = [
  http.get("/api/me", () =>
    HttpResponse.json({
      id: "test-user-id",
      email: "test@example.com",
      display_name: "Test User",
      is_admin: false,
      avatar_emoji: null,
    }),
  ),

  http.post("/api/auth/login", () => HttpResponse.json({ ok: true })),

  http.post("/api/auth/logout", () => HttpResponse.json({ ok: true })),

  http.get("/api/my/counters", () =>
    HttpResponse.json({
      user: { requerimiento: 5, evaluadores: 0 },
      total: { requerimiento: 42, evaluadores: 100 },
    }),
  ),

  http.get("/api/options", () =>
    HttpResponse.json({
      modes: [{ id: "0", name: "Mode 0", description: null }],
      strategies: [],
    }),
  ),

  // Default para el query `useNextPresetId` (non-dev). Devuelve null para que
  // el FE caiga al random local; tests especificos pueden override con server.use.
  http.get("/api/public/presets/next", () =>
    HttpResponse.json({ next_preset_id: null, reservation_id: null }),
  ),
];
