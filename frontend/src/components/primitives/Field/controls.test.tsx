import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Input, PasswordInput, Textarea } from "./controls";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · Field controls
// ─────────────────────────────────────────────────────────────────────────────

describe("Field controls (skinned)", () => {
  it("Input aplica el skin editorial", () => {
    render(<Input aria-label="campo" />);
    expect(screen.getByLabelText("campo").className).toContain("bg-surface-raised");
  });

  it("Textarea aplica el skin editorial", () => {
    render(<Textarea aria-label="nota" />);
    expect(screen.getByLabelText("nota").className).toContain("resize-y");
  });

  it("PasswordInput alterna entre password y text con el toggle", async () => {
    const user = userEvent.setup();
    render(
      <PasswordInput aria-label="clave" toggleLabels={{ show: "Mostrar", hide: "Ocultar" }} />,
    );
    const input = screen.getByLabelText("clave");
    expect(input).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Mostrar" }));
    expect(input).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Ocultar" }));
    expect(input).toHaveAttribute("type", "password");
  });
});
