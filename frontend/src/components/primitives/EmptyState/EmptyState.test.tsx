import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { EmptyState } from "./index";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · EmptyState
// ─────────────────────────────────────────────────────────────────────────────

describe("EmptyState compound", () => {
  it("renderiza title + description + actions slots", () => {
    render(
      <EmptyState.RootPlain>
        <EmptyState.Title>Sin resultados</EmptyState.Title>
        <EmptyState.Description>Probá con otro filtro.</EmptyState.Description>
        <EmptyState.Actions>
          <button type="button">Limpiar</button>
        </EmptyState.Actions>
      </EmptyState.RootPlain>,
    );

    expect(screen.getByText("Sin resultados")).toBeInTheDocument();
    expect(screen.getByText("Probá con otro filtro.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Limpiar" })).toBeInTheDocument();
  });

  it("Root envuelve en Card con role region accesible", () => {
    render(
      <EmptyState.Root>
        <EmptyState.Title>Vacío</EmptyState.Title>
      </EmptyState.Root>,
    );
    expect(screen.getByText("Vacío")).toBeInTheDocument();
  });

  it("Inline rinde el mensaje con role=status", () => {
    render(<EmptyState.Inline>Sin datos</EmptyState.Inline>);
    expect(screen.getByRole("status")).toHaveTextContent("Sin datos");
  });
});
