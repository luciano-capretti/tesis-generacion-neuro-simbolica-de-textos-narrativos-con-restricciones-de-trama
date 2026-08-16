import { describe, expect, it } from "vitest";
import { parseLastStoryRequest } from "./last-story-request";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · schema last-story-request
// ─────────────────────────────────────────────────────────────────────────────

describe("parseLastStoryRequest", () => {
  it("acepta payload mínimo válido", () => {
    const raw = JSON.stringify({ plot: "Un cuento", characters: ["Alice"] });
    const result = parseLastStoryRequest(raw);
    expect(result?.plot).toBe("Un cuento");
    expect(result?.characters).toEqual(["Alice"]);
  });

  it("devuelve null si raw es null/empty", () => {
    expect(parseLastStoryRequest(null)).toBeNull();
    expect(parseLastStoryRequest("")).toBeNull();
  });

  it("devuelve null si el JSON está corrupto", () => {
    expect(parseLastStoryRequest("{ no es json")).toBeNull();
  });

  it("descarta draft cuando el shape no matchea (no rompe render)", () => {
    const raw = JSON.stringify({ plot: 42, characters: "not an array" });
    expect(parseLastStoryRequest(raw)).toBeNull();
  });

  it("migra interleaving_strategy='parallel' a 'round_robin'", () => {
    const raw = JSON.stringify({
      plot: "Cuento viejo",
      characters: ["Alice"],
      interleaving_strategy: "parallel",
    });
    const result = parseLastStoryRequest(raw);
    expect(result?.interleaving_strategy).toBe("round_robin");
  });

  it("migra plot_schema_strategy='parallel' a 'round_robin'", () => {
    const raw = JSON.stringify({
      plot: "Cuento viejo",
      characters: ["Alice"],
      plot_schema_strategy: "parallel",
    });
    const result = parseLastStoryRequest(raw);
    expect(result?.plot_schema_strategy).toBe("round_robin");
  });

  it("preserva otras estrategias intactas", () => {
    const raw = JSON.stringify({
      plot: "Cuento",
      characters: ["Alice"],
      interleaving_strategy: "weighted_round_robin",
      plot_schema_strategy: "sequential",
    });
    const result = parseLastStoryRequest(raw);
    expect(result?.interleaving_strategy).toBe("weighted_round_robin");
    expect(result?.plot_schema_strategy).toBe("sequential");
  });
});
