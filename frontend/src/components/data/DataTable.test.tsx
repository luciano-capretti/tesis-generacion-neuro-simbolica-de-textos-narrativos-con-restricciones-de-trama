import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "./DataTable";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · DataTable
// ─────────────────────────────────────────────────────────────────────────────

interface Row {
  id: number;
  name: string;
  score: number;
}

const ROWS: Row[] = [
  { id: 1, name: "Charlie", score: 50 },
  { id: 2, name: "Alice", score: 90 },
  { id: 3, name: "Bob", score: 70 },
];

const COLUMNS: ColumnDef<Row, unknown>[] = [
  { accessorKey: "name", header: "Nombre" },
  { accessorKey: "score", header: "Score" },
];

describe("<DataTable>", () => {
  it("renderiza header + filas con data", () => {
    render(<DataTable data={ROWS} columns={COLUMNS} />);
    expect(screen.getByText("Nombre")).toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.getByText("Charlie")).toBeInTheDocument();
  });

  it("renderiza emptyState custom cuando data esta vacia", () => {
    render(
      <DataTable
        data={[]}
        columns={COLUMNS}
        emptyState={<div>nada por aqui</div>}
      />,
    );
    expect(screen.getByText("nada por aqui")).toBeInTheDocument();
  });

  it("renderiza skeletons cuando isLoading=true", () => {
    const { container } = render(
      <DataTable data={[]} columns={COLUMNS} isLoading loadingRowCount={3} />,
    );
    const skeletons = container.querySelectorAll(".skeleton");
    expect(skeletons.length).toBe(3 * COLUMNS.length);
  });

  it("sortable=true ordena al click", async () => {
    const user = userEvent.setup();
    render(<DataTable data={ROWS} columns={COLUMNS} sortable />);
    await user.click(screen.getByRole("button", { name: /Nombre/i }));

    const rowEls = screen.getAllByRole("row").slice(1); // sin header
    const firstCell = within(rowEls[0]).getAllByRole("cell")[0];
    expect(firstCell).toHaveTextContent("Alice");
  });

  it("paginated avanza con boton Página siguiente", async () => {
    const many: Row[] = Array.from({ length: 25 }, (_, i) => ({
      id: i,
      name: `n${i}`,
      score: i,
    }));
    const user = userEvent.setup();
    render(<DataTable data={many} columns={COLUMNS} paginated={{ pageSize: 10 }} />);

    expect(screen.getByText(/Página 1 de 3/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(screen.getByText(/Página 2 de 3/)).toBeInTheDocument();
  });
});
