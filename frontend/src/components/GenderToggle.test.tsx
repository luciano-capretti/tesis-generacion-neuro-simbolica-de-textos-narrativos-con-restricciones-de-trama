import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GenderToggle } from "./GenderToggle";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · GenderToggle
// ─────────────────────────────────────────────────────────────────────────────

describe("GenderToggle", () => {
  it("arranca deseleccionado (ningún item activo)", () => {
    render(<GenderToggle value={undefined} onChange={() => {}} />);
    expect(screen.getByText("Masculino").getAttribute("data-state")).toBe("off");
    expect(screen.getByText("Femenino").getAttribute("data-state")).toBe("off");
  });

  it("emite onChange('f') al clickear femenino", () => {
    const onChange = vi.fn();
    render(<GenderToggle value={undefined} onChange={onChange} />);
    fireEvent.click(screen.getByText("Femenino"));
    expect(onChange).toHaveBeenCalledWith("f");
  });

  it("emite onChange('m') al clickear masculino", () => {
    const onChange = vi.fn();
    render(<GenderToggle value={undefined} onChange={onChange} />);
    fireEvent.click(screen.getByText("Masculino"));
    expect(onChange).toHaveBeenCalledWith("m");
  });

  it("marca el item activo según value", () => {
    render(<GenderToggle value="m" onChange={() => {}} />);
    expect(screen.getByText("Masculino").getAttribute("data-state")).toBe("on");
    expect(screen.getByText("Femenino").getAttribute("data-state")).toBe("off");
  });
});
