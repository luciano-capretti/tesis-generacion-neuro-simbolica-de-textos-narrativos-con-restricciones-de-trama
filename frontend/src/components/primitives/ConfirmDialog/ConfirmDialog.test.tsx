import { describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmProvider } from "./ConfirmProvider";
import { useConfirm } from "./useConfirm";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · ConfirmDialog
// ─────────────────────────────────────────────────────────────────────────────

function Trigger({ onResult }: { onResult: (v: boolean) => void }) {
  const confirm = useConfirm();
  return (
    <button
      type="button"
      onClick={async () => {
        const result = await confirm({
          title: "¿Eliminar?",
          description: "No se puede deshacer.",
          confirmLabel: "Eliminar",
          cancelLabel: "Cancelar",
          variant: "danger",
        });
        onResult(result);
      }}
    >
      Abrir
    </button>
  );
}

describe("ConfirmDialog + useConfirm", () => {
  it("resuelve true cuando el usuario confirma", async () => {
    const user = userEvent.setup();
    let resolved: boolean | null = null;
    render(
      <ConfirmProvider>
        <Trigger onResult={(v) => (resolved = v)} />
      </ConfirmProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    expect(await screen.findByText("¿Eliminar?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Eliminar" }));
    await act(async () => {});
    expect(resolved).toBe(true);
  });

  it("resuelve false cuando el usuario cancela", async () => {
    const user = userEvent.setup();
    let resolved: boolean | null = null;
    render(
      <ConfirmProvider>
        <Trigger onResult={(v) => (resolved = v)} />
      </ConfirmProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await screen.findByText("¿Eliminar?");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await act(async () => {});
    expect(resolved).toBe(false);
  });

  it("tira si useConfirm se usa fuera de ConfirmProvider", () => {
    const consoleError = console.error;
    console.error = () => {};
    try {
      expect(() => render(<Trigger onResult={() => {}} />)).toThrow(/ConfirmProvider/);
    } finally {
      console.error = consoleError;
    }
  });
});
