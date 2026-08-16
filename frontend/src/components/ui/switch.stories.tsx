import type { Meta, StoryObj } from "@storybook/react-vite";
import { Label } from "./label";
import { Switch } from "./switch";

const meta = {
  title: "Shadcn/Switch",
  component: Switch,
  tags: ["autodocs"],
} satisfies Meta<typeof Switch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="w-80 divide-y divide-line rounded-lg border border-line bg-paper">
      <div className="flex items-center justify-between gap-4 px-5 py-4">
        <div>
          <Label htmlFor="dark-mode" className="font-medium">
            Modo oscuro
          </Label>
          <p className="text-xs text-muted-foreground">Tema warm-dark, sin negro puro.</p>
        </div>
        <Switch id="dark-mode" defaultChecked />
      </div>
      <div className="flex items-center justify-between gap-4 px-5 py-4">
        <div>
          <Label htmlFor="dev-mode" className="font-medium">
            Dev panel
          </Label>
          <p className="text-xs text-muted-foreground">Mostrar herramientas internas.</p>
        </div>
        <Switch id="dev-mode" />
      </div>
    </div>
  ),
};
