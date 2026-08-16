import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./server";
// Importa el side-effect de initReactI18next con los mismos locales que la
// app — sin esto los componentes que llaman `t("...")` devuelven la key
// cruda en tests y las aserciones por nombre visible (button name, etc.)
// fallan al cambiar a i18n.
import "@/i18n";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · setup global
// ─────────────────────────────────────────────────────────────────────────────

// MSW server por sesion. resetHandlers entre tests para no arrastrar overrides.
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
