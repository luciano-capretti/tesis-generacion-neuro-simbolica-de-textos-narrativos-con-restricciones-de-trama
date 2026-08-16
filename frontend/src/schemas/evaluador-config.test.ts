import { describe, expect, it } from "vitest";
import { evaluadorConfigSchema, evaluadorCharacterSchema } from "./evaluador-config";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · schema evaluador-config
// ─────────────────────────────────────────────────────────────────────────────

const validChar = {
  id: "1",
  name: "Aurelia",
  role: "la aprendiz",
  isProtagonist: true,
  traits: { valentia: 4, carisma: 3, bondad: 5, astucia: 4, maldad: 1 },
};

describe("evaluador-config schemas", () => {
  it("acepta config valida (mode 3)", () => {
    const ok = evaluadorConfigSchema.safeParse({
      mode: "3",
      model: "",
      strategy: "sequential",
      genre: "Realismo magico",
      arc: "viaje",
      plotText: "x".repeat(50),
      chars: [validChar],
      activeAoiNames: ["A1", "A2"],
    });
    expect(ok.success).toBe(true);
  });

  it("rechaza plot < 5 con i18n key", () => {
    const r = evaluadorConfigSchema.safeParse({
      mode: "3",
      model: "",
      strategy: "",
      genre: "",
      arc: "",
      plotText: "abc",
      chars: [],
      activeAoiNames: [],
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0].message).toBe("ev.validation.plotMin");
    }
  });

  it("rechaza mode invalido", () => {
    const r = evaluadorConfigSchema.safeParse({
      mode: "0",
      model: "",
      strategy: "",
      genre: "",
      arc: "",
      plotText: "x".repeat(10),
      chars: [],
      activeAoiNames: [],
    });
    expect(r.success).toBe(false);
  });

  it("trait fuera de [1,5] falla en characterSchema", () => {
    expect(
      evaluadorCharacterSchema.safeParse({
        ...validChar,
        traits: { ...validChar.traits, valentia: 6 },
      }).success,
    ).toBe(false);
  });
});
