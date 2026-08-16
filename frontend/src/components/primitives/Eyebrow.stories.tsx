import type { Meta, StoryObj } from "@storybook/react-vite";
import { Eyebrow } from "./Eyebrow";

const meta = {
  title: "Primitives/Eyebrow",
  component: Eyebrow,
  tags: ["autodocs"],
} satisfies Meta<typeof Eyebrow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithRule: Story = {
  args: { rule: true, children: "Sección", className: "text-ink-mute" },
};
export const NoRule: Story = { args: { children: "Etiqueta", className: "text-ink-mute" } };
export const Tight: Story = {
  args: { tracking: "tight", children: "Criterio", className: "text-accent-ink" },
};

export const Variantes: Story = {
  render: () => (
    <div className="flex flex-col gap-3 text-ink-mute">
      <Eyebrow rule>Default rule (w-8 bg-accent)</Eyebrow>
      <Eyebrow rule="h-px w-6 bg-ink-mute">Rule custom</Eyebrow>
      <Eyebrow>Sin rule</Eyebrow>
      <Eyebrow tracking="tight" className="text-accent-ink">
        Tracking tight
      </Eyebrow>
    </div>
  ),
};
