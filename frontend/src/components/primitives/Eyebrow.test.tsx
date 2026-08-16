import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Eyebrow } from "./Eyebrow";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · Eyebrow
// ─────────────────────────────────────────────────────────────────────────────

describe("Eyebrow", () => {
  it("renderiza la hairline cuando rule está presente", () => {
    const { container } = render(<Eyebrow rule>Sección</Eyebrow>);
    const rule = container.querySelector("span[aria-hidden]");
    expect(rule).not.toBeNull();
    expect(rule?.className).toContain("bg-accent");
  });

  it("no renderiza hairline sin rule", () => {
    const { container } = render(<Eyebrow>Etiqueta</Eyebrow>);
    expect(container.querySelector("span[aria-hidden]")).toBeNull();
  });

  it("acepta un rule custom (ancho/color)", () => {
    const { container } = render(<Eyebrow rule="h-px w-6 bg-white/60">x</Eyebrow>);
    expect(container.querySelector("span[aria-hidden]")?.className).toContain("w-6");
  });

  it("aplica el tracking variant y el text-xxs base", () => {
    render(<Eyebrow tracking="tight">label</Eyebrow>);
    const el = screen.getByText("label");
    expect(el.className).toContain("text-xxs");
    expect(el.className).toContain("tracking-caps");
  });

  it("permite override de className", () => {
    render(<Eyebrow className="custom-cls">x</Eyebrow>);
    expect(screen.getByText("x").className).toContain("custom-cls");
  });

  // Contrato del que dependen las migraciones: con `rule` el wrapper es
  // inline-flex, y un `className` con `flex` lo pisa vía twMerge. Si esto se
  // rompe (cambio de cn o de la base cva), Home/HomeStats/etc. cambian de layout.
  it("aplica inline-flex con rule y el className lo puede pisar (twMerge)", () => {
    const { rerender } = render(<Eyebrow rule>x</Eyebrow>);
    expect(screen.getByText("x").className).toContain("inline-flex");
    rerender(
      <Eyebrow rule className="flex">
        x
      </Eyebrow>,
    );
    const cls = screen.getByText("x").className;
    expect(cls).toContain("flex");
    expect(cls).not.toContain("inline-flex");
  });
});
