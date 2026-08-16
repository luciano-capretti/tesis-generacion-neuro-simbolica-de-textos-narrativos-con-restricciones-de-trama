import type { Meta, StoryObj } from "@storybook/react-vite";
import { TableToolbar } from "./TableToolbar";

const noop = () => {};

const meta = {
  title: "Admin/TableToolbar",
  component: TableToolbar,
  decorators: [
    (Story) => (
      <div className="max-w-3xl overflow-hidden rounded-md border border-line bg-surface">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TableToolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

const FilterPill = ({ label }: { label: string }) => (
  <span className="rounded-sm border border-line bg-surface px-3 py-2 font-mono text-xs tracking-wide text-ink-soft uppercase">
    {label} ▾
  </span>
);

export const SearchOnly: Story = {
  args: {
    search: { value: "", onChange: noop, placeholder: "Buscar por email o nombre…" },
  },
};

export const SearchAndFilters: Story = {
  args: {
    search: { value: "", onChange: noop, placeholder: "Buscar cuento…" },
    children: (
      <>
        <FilterPill label="Modelo creador" />
        <FilterPill label="Modelo juez" />
        <FilterPill label="Modo" />
      </>
    ),
    meta: "363 totales",
  },
};
