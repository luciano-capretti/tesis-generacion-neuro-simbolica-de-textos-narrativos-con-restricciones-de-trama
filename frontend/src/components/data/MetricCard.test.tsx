import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MetricCard } from "./MetricCard";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · MetricCard
// ─────────────────────────────────────────────────────────────────────────────

describe("<MetricCard>", () => {
  it("renderiza label + value", () => {
    render(<MetricCard label="Cuentos" value={123} />);
    expect(screen.getByText("Cuentos")).toBeInTheDocument();
    expect(screen.getByText("123")).toBeInTheDocument();
  });

  it("renderiza trend up", () => {
    render(<MetricCard label="x" value={1} trend={{ direction: "up", text: "+12%" }} />);
    expect(screen.getByText("+12%")).toBeInTheDocument();
  });

  it("renderiza skeleton si isLoading", () => {
    const { container } = render(<MetricCard label="x" value={1} isLoading />);
    expect(container.querySelector(".skeleton")).not.toBeNull();
  });

  it("renderiza icon slot", () => {
    render(
      <MetricCard
        label="x"
        value={1}
        icon={<span data-testid="icon">★</span>}
      />,
    );
    expect(screen.getByTestId("icon")).toBeInTheDocument();
  });
});
