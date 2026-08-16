import { describe, expect, it } from "vitest";
import { offsetWithin } from "./useTextSelection";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · useTextSelection
// ─────────────────────────────────────────────────────────────────────────────

describe("offsetWithin", () => {
  it("calcula offsets sobre un container plano", () => {
    document.body.innerHTML = `<div id="c">Hola mundo</div>`;
    const c = document.getElementById("c")!;
    const text = c.firstChild!;
    expect(offsetWithin(c, text, 0)).toBe(0);
    expect(offsetWithin(c, text, 4)).toBe(4);
    expect(offsetWithin(c, text, 10)).toBe(10);
  });

  it("respeta nodos intercalados (mark dentro de un parrafo)", () => {
    document.body.innerHTML = `<p id="p">Hola <mark>mundo</mark> raro</p>`;
    const p = document.getElementById("p")!;
    const lastText = p.childNodes[2]!; // " raro"
    // offset 1 dentro de " raro" -> total "Hola mundo " (5+5+1=11) + 1 = 12
    expect(offsetWithin(p, lastText, 1)).toBe(11);
  });
});
