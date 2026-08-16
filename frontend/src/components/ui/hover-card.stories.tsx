import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card";

const meta = {
  title: "Shadcn/HoverCard",
  component: HoverCard,
  tags: ["autodocs"],
} satisfies Meta<typeof HoverCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <HoverCard open>
      <HoverCardTrigger asChild>
        <Button variant="link">@lucho</Button>
      </HoverCardTrigger>
      <HoverCardContent className="w-72">
        <div className="space-y-2 text-sm">
          <p className="font-display text-base font-medium">Luciano Capretti</p>
          <p className="text-muted-foreground">
            Tesis: generación de cuentos con LLM. Evalúa pares con rúbrica humana + LaaJ.
          </p>
        </div>
      </HoverCardContent>
    </HoverCard>
  ),
};
