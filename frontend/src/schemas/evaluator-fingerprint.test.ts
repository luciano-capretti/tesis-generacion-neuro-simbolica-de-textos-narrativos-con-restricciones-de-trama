import { describe, expect, it } from "vitest";
import { parseEvaluatorFingerprint } from "./evaluator-fingerprint";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · schema evaluator-fingerprint
// ─────────────────────────────────────────────────────────────────────────────

describe("parseEvaluatorFingerprint", () => {
  it("acepta shape valida {fp, issuedAt}", () => {
    const raw = JSON.stringify({
      fp: "550e8400-e29b-41d4-a716-446655440000",
      issuedAt: 1700000000000,
    });
    expect(parseEvaluatorFingerprint(raw)).toEqual({
      fp: "550e8400-e29b-41d4-a716-446655440000",
      issuedAt: 1700000000000,
    });
  });

  it("rechaza string crudo legacy (no JSON)", () => {
    expect(parseEvaluatorFingerprint("legacy-raw-fingerprint-string")).toBeNull();
  });

  it("rechaza objeto con fp no-UUID", () => {
    const raw = JSON.stringify({ fp: "not-a-uuid", issuedAt: 1700000000000 });
    expect(parseEvaluatorFingerprint(raw)).toBeNull();
  });

  it("rechaza objeto sin issuedAt", () => {
    const raw = JSON.stringify({ fp: "550e8400-e29b-41d4-a716-446655440000" });
    expect(parseEvaluatorFingerprint(raw)).toBeNull();
  });

  it("devuelve null para input null", () => {
    expect(parseEvaluatorFingerprint(null)).toBeNull();
  });
});
