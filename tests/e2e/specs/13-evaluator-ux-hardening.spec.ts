import { test, expect } from "../helpers/fixtures.js";

/**
 * UX hardening del evaluator-public:
 *   - el componente GenerationProgress muestra un aviso "esta tardando" tras
 *     un umbral de inactividad (default 120s) y un boton "Reintentar"
 *     opcional via i18n.
 *
 * Mockeamos `/api/public/pairs` para que nunca responda dentro del test
 * (no llega al backend real -> 0 LLM cost). Verificamos que el aviso NO
 * aparece antes del umbral. La aparicion real tras 120s queda como smoke
 * manual; un test que avance 2 minutos reales seria demasiado lento, y un
 * fake-timer cross-iframe en Playwright es invasivo.
 *
 * El TTL del fingerprint (14 dias) en lib/api.ts se verifica por inspeccion
 * de codigo + DevTools manual: el storage key
 * `tesis-evaluator-client-fingerprint` debe contener JSON
 * {fp:string, issuedAt:number}; los valores legacy (string crudo) se rotan
 * al primer POST a /pairs o /evaluation.
 */
test.describe("13 · Evaluator UX hardening", () => {
  test("aviso 'esta tardando' no aparece antes del umbral default", async ({
    page,
  }) => {
    // Mock que nunca resuelve -> el cliente queda en estado generating.
    await page.route("**/api/public/pairs", async () => {
      await new Promise(() => {
        /* nunca resuelve durante el test */
      });
    });

    await page.goto("/");

    // Cerrar onboarding si esta abierto.
    await page.evaluate(() => {
      window.postMessage({ type: "onboarding:close" }, "*");
    });

    // Disparar la generacion clickeando el boton principal (el copy depende
    // de i18n; usamos el role + filtro flexible).
    const startButton = page
      .getByRole("button")
      .filter({ hasText: /comenzar|empezar|generar/i })
      .first();
    if (await startButton.isVisible().catch(() => false)) {
      await startButton.click();
    }

    // El aviso de stalled NO debe estar visible antes del umbral.
    await expect(page.getByTestId("generation-stalled")).toBeHidden({
      timeout: 3_000,
    });
  });
});
