import type { Meta, StoryObj } from "@storybook/react-vite";
import { Label } from "./label";
import { RadioGroup, RadioGroupItem } from "./radio-group";

const meta = {
  title: "Shadcn/RadioGroup",
  component: RadioGroup,
  tags: ["autodocs"],
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <fieldset className="w-80 space-y-3 rounded-lg border border-line bg-paper p-6">
      <legend className="-ml-1 px-1 font-display text-base font-medium">Modo de generación</legend>
      <p className="text-sm text-muted-foreground">Elegí qué pipeline aplicar al próximo cuento.</p>
      <RadioGroup defaultValue="mode-3" className="space-y-2 pt-1">
        {[
          ["mode-0", "Modo 0", "Baseline sin guía"],
          ["mode-3", "Modo 3", "Con AoIs"],
          ["mode-4", "Modo 4", "AoIs + ranking"],
        ].map(([value, label, desc]) => (
          <div key={value} className="flex items-start gap-3">
            <RadioGroupItem id={value} value={value} className="mt-0.5" />
            <div>
              <Label htmlFor={value} className="font-medium">
                {label}
              </Label>
              <p className="text-xs text-muted-foreground">{desc}</p>
            </div>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  ),
};
