import { test as base, type APIRequestContext } from "@playwright/test";
import { closePool } from "./db.js";
import { createAndLogin, type RegisteredUser } from "./auth.js";

export interface E2EFixtures {
  authedApi: APIRequestContext;
  authedUser: RegisteredUser;
}

/**
 * Fixture que expone un APIRequestContext ya logueado contra la app.
 * Cada test recibe un user nuevo (email único) → aislamiento de data por spec.
 */
export const test = base.extend<E2EFixtures>({
  authedUser: async ({ playwright, baseURL }, use) => {
    const api = await playwright.request.newContext({ baseURL });
    const user = await createAndLogin(api);
    // El context queda guardado en el contexto con la cookie de sesión. Lo pasamos
    // en el siguiente fixture `authedApi`.
    (globalThis as any).__e2e_authed_ctx = api;
    await use(user);
    await api.dispose();
  },
  authedApi: async ({ authedUser: _u }, use) => {
    const ctx = (globalThis as any).__e2e_authed_ctx as APIRequestContext;
    await use(ctx);
  },
});

export { expect } from "@playwright/test";

// Cierre global de conexiones al terminar la suite.
test.afterAll(async () => {
  /* pool se cierra en teardown global */
});

process.on("exit", () => {
  // best-effort; si falla, no rompe nada
  closePool().catch(() => void 0);
});
