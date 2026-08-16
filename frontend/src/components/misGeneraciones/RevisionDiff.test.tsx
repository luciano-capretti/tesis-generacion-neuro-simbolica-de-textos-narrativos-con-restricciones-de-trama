import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RevisionDiff } from "./RevisionDiff";
import type { DocumentRevisionDetail } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · RevisionDiff
// ─────────────────────────────────────────────────────────────────────────────

function rev(bodyPlain: string, title: string | null = "T"): DocumentRevisionDetail {
  return {
    id: "r" + Math.random(),
    revision: 0,
    author_kind: "user",
    title,
    body_plain: bodyPlain,
    aux_json: { marks: [], notes: "" },
    change_summary: null,
    created_at: new Date().toISOString(),
  };
}

describe("RevisionDiff", () => {
  it("rev 0 (sin previous) renderiza el cuerpo completo sin diff", () => {
    render(<RevisionDiff current={rev("Texto inicial del cuento")} previous={null} />);
    expect(screen.getByText(/Texto inicial del cuento/)).toBeInTheDocument();
  });

  it("renderiza JSX seguro — input con HTML/script se muestra como texto, no se ejecuta", () => {
    const malicious = `<script>window.__pwned = true</script><img src=x onerror=alert(1)>`;
    render(<RevisionDiff current={rev(malicious)} previous={null} />);
    // El texto aparece como string literal en el DOM.
    expect(screen.getByText((content) => content.includes("<script>"))).toBeInTheDocument();
    // No se inyecto un <script> real, ni un <img>.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- acceso a prop inyectada por el test
    expect((window as any).__pwned).toBeUndefined();
    expect(document.querySelectorAll("script").length).toBe(0);
    expect(document.querySelector("img[onerror]")).toBeNull();
  });

  it("muestra cambios via <ins>/<del> cuando hay diff de cuerpo", () => {
    const prev = rev("Habia una vez un escarabajo curioso");
    const curr = rev("Habia una vez un caracol curioso");
    const { container } = render(<RevisionDiff current={curr} previous={prev} />);
    expect(container.querySelectorAll("ins").length).toBeGreaterThan(0);
    expect(container.querySelectorAll("del").length).toBeGreaterThan(0);
  });
});
