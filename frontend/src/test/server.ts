import { setupServer } from "msw/node";
import { handlers } from "./handlers";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · server MSW
// ─────────────────────────────────────────────────────────────────────────────

/** Singleton MSW server para todos los tests del project "unit". */
export const server = setupServer(...handlers);
