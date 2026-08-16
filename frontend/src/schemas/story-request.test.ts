import { describe, expect, it } from "vitest";
import {
  aoisStepSchema,
  characterSchema,
  charactersStepSchema,
  configStepSchema,
  formaStepSchema,
  plotStepSchema,
  storyRequestSchema,
  STEP_FIELDS,
} from "./story-request";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · schema story-request
// ─────────────────────────────────────────────────────────────────────────────

const validChar = {
  id: "1",
  name: "Aurelia",
  role: "la aprendiz",
  isProtagonist: true,
  traits: { valentia: 4, carisma: 3, bondad: 5, astucia: 4, maldad: 1 },
};

describe("story-request schemas", () => {
  describe("configStepSchema", () => {
    it("acepta config valida", () => {
      expect(() =>
        configStepSchema.parse({
          mode: "4",
          model: "gpt-5.4",
          judgeModel: "gemini",
          generationMethod: "interleaving",
          strategyBase: "sequential",
          temperature: 0.7,
        }),
      ).not.toThrow();
    });

    it("rechaza mode vacio con i18n key", () => {
      const r = configStepSchema.safeParse({ mode: "" });
      expect(r.success).toBe(false);
      if (!r.success) {
        expect(r.error.issues[0].message).toBe("req.config.modeRequired");
      }
    });

    it("acepta todos los strings (defaults los provee useForm, no el schema)", () => {
      const r = configStepSchema.parse({
        mode: "4",
        model: "",
        judgeModel: "",
        generationMethod: "",
        strategyBase: "sequential",
        temperature: 0.7,
      });
      expect(r.model).toBe("");
      expect(r.judgeModel).toBe("");
      expect(r.generationMethod).toBe("");
      expect(r.strategyBase).toBe("sequential");
    });
  });

  describe("plotStepSchema", () => {
    it("plot >= 5 chars OK; < 5 falla con req.validation.plotMin", () => {
      expect(
        plotStepSchema.safeParse({ plotText: "hola_mundo", storyTitle: "" }).success,
      ).toBe(true);
      const r = plotStepSchema.safeParse({ plotText: "abc", storyTitle: "" });
      expect(r.success).toBe(false);
      if (!r.success) {
        expect(r.error.issues[0].message).toBe("req.validation.plotMin");
      }
    });
  });

  describe("characterSchema", () => {
    it("trait fuera de [1,5] falla", () => {
      expect(
        characterSchema.safeParse({
          ...validChar,
          traits: { ...validChar.traits, valentia: 6 },
        }).success,
      ).toBe(false);
    });

    it("name vacio es OK (validacion por mode vive en el page)", () => {
      expect(characterSchema.safeParse({ ...validChar, name: "" }).success).toBe(true);
    });
  });

  describe("charactersStepSchema", () => {
    it("array vacio es OK (la validacion 'al menos uno con name' vive en el page)", () => {
      expect(charactersStepSchema.safeParse({ chars: [] }).success).toBe(true);
    });
  });

  describe("formaStepSchema", () => {
    it("ambos requieren string (no necesariamente non-empty)", () => {
      expect(formaStepSchema.safeParse({ genre: "", arc: "viaje" }).success).toBe(true);
    });
  });

  describe("aoisStepSchema", () => {
    it("acepta activeAoiNames=[] y selectedInterleavingPresetId=null explicitos", () => {
      const r = aoisStepSchema.parse({
        activeAoiNames: [],
        selectedInterleavingPresetId: null,
      });
      expect(r.activeAoiNames).toEqual([]);
      expect(r.selectedInterleavingPresetId).toBeNull();
    });
  });

  describe("storyRequestSchema (merge global)", () => {
    it("parsea un payload feliz completo", () => {
      const ok = storyRequestSchema.safeParse({
        mode: "4",
        model: "",
        judgeModel: "",
        generationMethod: "",
        strategyBase: "sequential",
        temperature: 0.7,
        plotText: "x".repeat(50),
        storyTitle: "",
        chars: [validChar],
        genre: "Realismo magico",
        arc: "viaje",
        activeAoiNames: [],
        selectedInterleavingPresetId: null,
      });
      expect(ok.success).toBe(true);
    });

    it("rechaza si plot < 5 chars (req.validation.plotMin)", () => {
      const r = storyRequestSchema.safeParse({
        mode: "4",
        model: "",
        judgeModel: "",
        generationMethod: "",
        strategyBase: "sequential",
        temperature: 0.7,
        plotText: "abc",
        storyTitle: "",
        chars: [],
        genre: "",
        arc: "viaje",
        activeAoiNames: [],
        selectedInterleavingPresetId: null,
      });
      expect(r.success).toBe(false);
    });
  });

  describe("STEP_FIELDS", () => {
    it("cubre las 5 keys del wizard", () => {
      expect(Object.keys(STEP_FIELDS).sort()).toEqual([
        "aois",
        "characters",
        "config",
        "forma",
        "plot",
      ]);
    });
  });
});
