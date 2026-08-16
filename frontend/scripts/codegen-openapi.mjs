#!/usr/bin/env node
/**
 * Genera frontend/src/types/api.gen.ts desde /openapi.json del backend.
 * Requiere `docker compose up` corriendo.
 *
 * Uso:
 *   pnpm codegen
 *
 * Override URL via env (útil para apuntar a un backend remoto):
 *   OPENAPI_URL=http://otro-host:puerto/openapi.json pnpm codegen
 */
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import openapiTS, { astToString } from "openapi-typescript";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OPENAPI_URL = process.env.OPENAPI_URL || "http://127.0.0.1:8000/openapi.json";
const OUTPUT = resolve(__dirname, "../src/types/api.gen.ts");

async function main() {
  // Verificación de disponibilidad: si el backend no responde, error
  // claro con instrucción concreta (no dejar que openapiTS tire un
  // ECONNREFUSED críptico).
  try {
    const res = await fetch(OPENAPI_URL, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
  } catch (err) {
    console.error(`[codegen] No se pudo leer ${OPENAPI_URL}`);
    console.error(`[codegen] ${err.message}`);
    console.error(`[codegen] Levantá el backend con: docker compose up`);
    process.exit(1);
  }

  const ast = await openapiTS(new URL(OPENAPI_URL));
  // Header sin timestamp para preservar idempotencia: si el OpenAPI no
  // cambió, pnpm codegen debe producir cero diff en git. El "cuándo se
  // generó" vive en git log, no en el archivo.
  const header =
    `// GENERATED — NO EDITAR.\n` +
    `// Regenerar con: pnpm codegen\n` +
    `// Source: ${OPENAPI_URL}\n\n`;
  await writeFile(OUTPUT, header + astToString(ast));
  console.log(`[codegen] OK → ${OUTPUT}`);
}

main().catch((err) => {
  console.error("[codegen] Error:", err);
  process.exit(1);
});
