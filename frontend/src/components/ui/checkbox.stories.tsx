import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox } from "./checkbox";
import { Label } from "./label";

const meta = {
  title: "Shadcn/Checkbox",
  component: Checkbox,
  tags: ["autodocs"],
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="w-80 space-y-4 rounded-lg border border-line bg-paper p-6">
      <p className="font-display text-base font-medium">Filtros</p>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Checkbox id="favorite" />
          <Label htmlFor="favorite">Marcar como favorito</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="public" defaultChecked />
          <Label htmlFor="public">Mostrar cuentos públicos</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="drafts" />
          <Label htmlFor="drafts">Incluir borradores</Label>
        </div>
      </div>
    </div>
  ),
};

export const Checked: Story = {
  render: () => (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-paper px-4 py-3">
      <Checkbox id="checked" defaultChecked />
      <Label htmlFor="checked">Activado</Label>
    </div>
  ),
};
