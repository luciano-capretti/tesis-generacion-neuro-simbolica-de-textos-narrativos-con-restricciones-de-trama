import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { Spinner } from "./Spinner";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · Spinner
// ─────────────────────────────────────────────────────────────────────────────

describe("Spinner", () => {
  it("usa size md por defecto", () => {
    const { container } = render(<Spinner />);
    expect(container.querySelector("span")?.className).toContain("h-8");
  });

  it("aplica el size explicito", () => {
    const { container } = render(<Spinner size="lg" />);
    expect(container.querySelector("span")?.className).toContain("h-12");
  });

  it("permite override de className", () => {
    const { container } = render(<Spinner className="custom-cls" />);
    expect(container.querySelector("span")?.className).toContain("custom-cls");
  });
});
