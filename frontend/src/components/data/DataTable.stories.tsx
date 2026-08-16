import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "./DataTable";

interface Row {
  id: number;
  name: string;
  email: string;
  score: number;
}

const ROWS: Row[] = [
  { id: 1, name: "Aurelia", email: "aurelia@ex.com", score: 87 },
  { id: 2, name: "Teo", email: "teo@ex.com", score: 64 },
  { id: 3, name: "Mireya", email: "mireya@ex.com", score: 92 },
  { id: 4, name: "Bruno", email: "bruno@ex.com", score: 71 },
];

const COLUMNS: ColumnDef<Row, unknown>[] = [
  { accessorKey: "name", header: "Nombre" },
  { accessorKey: "email", header: "Email" },
  { accessorKey: "score", header: "Score" },
];

const meta: Meta<typeof DataTable<Row>> = {
  title: "Data/DataTable",
  component: DataTable<Row>,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof DataTable<Row>>;

export const Default: Story = { args: { data: ROWS, columns: COLUMNS } };

export const Sortable: Story = { args: { data: ROWS, columns: COLUMNS, sortable: true } };

export const Paginated: Story = {
  args: {
    data: Array.from({ length: 25 }, (_, i) => ({
      id: i,
      name: `Usuario ${i}`,
      email: `u${i}@ex.com`,
      score: Math.floor(Math.random() * 100),
    })),
    columns: COLUMNS,
    paginated: { pageSize: 8 },
  },
};

export const Loading: Story = {
  args: { data: [], columns: COLUMNS, isLoading: true, loadingRowCount: 4 },
};

export const Empty: Story = { args: { data: [], columns: COLUMNS } };
