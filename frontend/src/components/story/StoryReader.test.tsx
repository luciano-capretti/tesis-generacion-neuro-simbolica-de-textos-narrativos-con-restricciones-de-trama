import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { StoryReader } from "./StoryReader";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · StoryReader
// ─────────────────────────────────────────────────────────────────────────────

function wrap(ui: React.ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>);
}

describe("StoryReader", () => {
  it("renderiza el texto del cuento", () => {
    wrap(<StoryReader story="Hola mundo" marks={[]} />);
    expect(screen.getByText(/Hola mundo/)).toBeInTheDocument();
  });

  it("aplica aria-label cuando se pasa", () => {
    wrap(<StoryReader story="X" marks={[]} aria-label="Cuento del usuario" />);
    expect(screen.getByLabelText("Cuento del usuario")).toBeInTheDocument();
  });

  it("renderiza marks como <mark> dentro del articulo", () => {
    const { container } = wrap(
      <StoryReader
        story="Habia una vez un escarabajo"
        marks={[{ id: "m1", start: 0, end: 5, kind: "highlight", note: "n", color: "yellow" }]}
      />,
    );
    const marks = container.querySelectorAll("mark");
    expect(marks.length).toBeGreaterThan(0);
  });
});
