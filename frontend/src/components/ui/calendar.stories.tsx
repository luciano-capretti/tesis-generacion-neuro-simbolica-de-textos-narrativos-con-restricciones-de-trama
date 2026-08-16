import type { Meta, StoryObj } from "@storybook/react-vite";
import { Calendar } from "./calendar";

const meta = {
  title: "Shadcn/Calendar",
  component: Calendar,
  tags: ["autodocs"],
} satisfies Meta<typeof Calendar>;

export default meta;
type Story = StoryObj<typeof meta>;

// El root de la primitive es `w-fit` (shrink-to-content). Si no le forzamos
// un ancho, los días colapsan a su minimo y se ven todos pegados. Cambiamos
// el `--cell-size` para que cada celda tenga más respiro.
export const Default: Story = {
  args: { mode: "single" },
  render: (args) => (
    <div className="rounded-lg border border-line bg-paper p-3 shadow-sm">
      <Calendar {...args} className="[--cell-size:2.25rem]" />
    </div>
  ),
};
