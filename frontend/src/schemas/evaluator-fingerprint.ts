import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// SCHEMA · evaluator-fingerprint
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Shape persistida en `localStorage["tesis-evaluator-client-fingerprint"]`.
 *
 * Antes parseabamos con typeof checks manuales en api/client.ts. Migrado a Zod
 * para fallar limpio + tener un tipo unico (`EvaluatorFingerprint`) que la
 * funcion publicEvaluatorFingerprintHeaders consume.
 */
export const evaluatorFingerprintSchema = z.object({
  fp: z.string().uuid(),
  issuedAt: z.number().int().positive(),
});

export type EvaluatorFingerprint = z.infer<typeof evaluatorFingerprintSchema>;

/** Parse seguro: devuelve null si el storage tiene shape invalido o legacy. */
export function parseEvaluatorFingerprint(raw: string | null): EvaluatorFingerprint | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const result = evaluatorFingerprintSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    // Valor legacy (string crudo previo a TTL) o JSON corrupto: forzar rotacion.
    return null;
  }
}
