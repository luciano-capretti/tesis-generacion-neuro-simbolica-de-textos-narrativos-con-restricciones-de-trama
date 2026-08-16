import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Tag } from "./Tag";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · Tag
// ─────────────────────────────────────────────────────────────────────────────

describe("Tag", () => {
  it("usa tone neutral por defecto", () => {
    render(<Tag>label</Tag>);
    const tag = screen.getByText("label");
    expect(tag.className).toContain("bg-muted");
  });

  it("aplica clases del tone explicito", () => {
    render(<Tag tone="success">ok</Tag>);
    const tag = screen.getByText("ok");
    expect(tag.className).toContain("text-success");
  });

  it("permite override de className", () => {
    render(
      <Tag tone="info" className="custom-cls">
        info
      </Tag>,
    );
    expect(screen.getByText("info").className).toContain("custom-cls");
  });

  it("aplica shape (default rounded-md / pill rounded-full)", () => {
    const { rerender } = render(<Tag>x</Tag>);
    expect(screen.getByText("x").className).toContain("rounded-md");
    rerender(<Tag shape="pill">x</Tag>);
    expect(screen.getByText("x").className).toContain("rounded-full");
  });

  it("aplica tone solid (bg-ink)", () => {
    render(<Tag tone="solid">admin</Tag>);
    expect(screen.getByText("admin").className).toContain("bg-ink");
  });
});
