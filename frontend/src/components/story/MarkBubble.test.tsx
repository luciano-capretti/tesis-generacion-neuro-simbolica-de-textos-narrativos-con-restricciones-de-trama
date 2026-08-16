import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MarkBubble, type MarkBubbleState } from "./MarkBubble";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · MarkBubble
// ─────────────────────────────────────────────────────────────────────────────

function baseBubble(panel: "mark" | "refine" = "mark"): MarkBubbleState {
  return {
    start: 0,
    end: 10,
    x: 100,
    y: 100,
    note: "",
    panel,
    refineInstructions: "",
  };
}

function noopHandlers() {
  return {
    onPointerDownContent: vi.fn(),
    onCancel: vi.fn(),
    onConfirmMark: vi.fn(),
    onOpenRefinePanel: vi.fn(),
    onMarkNoteChange: vi.fn(),
    onRefineInstructionsChange: vi.fn(),
    onRefineBackToMarkPanel: vi.fn(),
    onSubmitRefineFromBubble: vi.fn(),
  };
}

describe("MarkBubble", () => {
  it("panel mark: renderiza excerpt + textarea + 3 botones", () => {
    render(
      <MarkBubble
        bubble={baseBubble("mark")}
        draftText="hola mundo extra"
        generationId="g1"
        refineBusy={false}
        refineLocked={false}
        bubbleRefineError={null}
        {...noopHandlers()}
      />,
    );
    // excerpt = primeros 10 chars
    expect(screen.getByText("hola mundo")).toBeInTheDocument();
    // 3 botones: Cancelar, Refinar, Guardar
    expect(screen.getAllByRole("button")).toHaveLength(3);
  });

  it("panel refine: renderiza instrucciones + 2 botones (Back, Generate)", () => {
    render(
      <MarkBubble
        bubble={baseBubble("refine")}
        draftText="hola mundo extra"
        generationId="g1"
        refineBusy={false}
        refineLocked={false}
        bubbleRefineError={null}
        {...noopHandlers()}
      />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("cambio en textarea de nota dispara onMarkNoteChange", async () => {
    const handlers = noopHandlers();
    const user = userEvent.setup();
    render(
      <MarkBubble
        bubble={baseBubble("mark")}
        draftText="hola mundo extra"
        generationId="g1"
        refineBusy={false}
        refineLocked={false}
        bubbleRefineError={null}
        {...handlers}
      />,
    );
    const textarea = screen.getByRole("textbox");
    await user.type(textarea, "X");
    expect(handlers.onMarkNoteChange).toHaveBeenCalled();
  });

  it("placement sidebar: renderiza dentro de un contenedor absolute, no fixed", () => {
    const { container } = render(
      <MarkBubble
        bubble={baseBubble("mark")}
        draftText="hola mundo extra"
        generationId="g1"
        refineBusy={false}
        refineLocked={false}
        bubbleRefineError={null}
        placement="sidebar"
        {...noopHandlers()}
      />,
    );
    // sidebar => wrapper con .absolute, no .fixed
    expect(container.querySelector(".absolute")).toBeTruthy();
    expect(container.querySelector(".fixed")).toBeNull();
  });
});
