import { describe, expect, it } from "vitest";
import { buildStoryPayload, DEFAULT_TRAITS, type Character } from "./shared";
import type { CharacterGender } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · Requerimiento shared
// ─────────────────────────────────────────────────────────────────────────────

function makeChar(gender?: CharacterGender): Character {
  return {
    id: "1",
    name: "Bruno",
    role: "el guía",
    isProtagonist: true,
    traits: { ...DEFAULT_TRAITS },
    gender,
  };
}

function baseArgs(overrides: Partial<Parameters<typeof buildStoryPayload>[0]> = {}) {
  return {
    plot: "Una historia de prueba.",
    storyTitle: "",
    genre: "fantasía",
    arc: "viaje",
    chars: [makeChar()],
    mode: "4",
    model: "",
    judgeModel: "",
    generationMethod: "",
    activeAoiNames: ["naturaleza"],
    strategy: "sequential",
    temperature: 0.7,
    experiment: null,
    ...overrides,
  };
}

describe("buildStoryPayload — género por personaje", () => {
  it("modo 4: incluye gender en character_attributes cuando está seleccionado", () => {
    const payload = buildStoryPayload(baseArgs({ mode: "4", chars: [makeChar("f")] }));
    expect(payload.character_attributes?.[0].gender).toBe("f");
  });

  it("modo 4: omite gender cuando está deseleccionado", () => {
    const payload = buildStoryPayload(baseArgs({ mode: "4", chars: [makeChar(undefined)] }));
    expect(payload.character_attributes?.[0].gender).toBeUndefined();
  });

  it("modo 3: incluye gender en character_descriptions cuando está seleccionado", () => {
    const payload = buildStoryPayload(baseArgs({ mode: "3", chars: [makeChar("f")] }));
    expect(payload.character_descriptions?.[0].gender).toBe("f");
  });
});
