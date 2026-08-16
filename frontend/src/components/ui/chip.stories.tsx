import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";

import { Chip, ChipCode } from "./chip";

const meta = {
  title: "Shadcn/Chip",
  component: Chip,
  tags: ["autodocs"],
} satisfies Meta<typeof Chip>;

export default meta;
type Story = StoryObj<typeof meta>;

function AOIsDemo() {
  const [pressed, setPressed] = React.useState<Record<string, boolean>>({
    "aoi-01": true,
  });
  const aois = [
    { code: "aoi-01", label: "Naturaleza" },
    { code: "aoi-04", label: "Vínculo" },
    { code: "aoi-07", label: "Tensión" },
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {aois.map((a) => (
        <Chip
          key={a.code}
          pressed={!!pressed[a.code]}
          onPressedChange={(v) => setPressed((p) => ({ ...p, [a.code]: v }))}
        >
          {a.label}
          <ChipCode>{a.code}</ChipCode>
        </Chip>
      ))}
      <Chip disabled>
        Pérdida
        <ChipCode>aoi-08</ChipCode>
      </Chip>
    </div>
  );
}

export const AOIs: Story = {
  render: () => <AOIsDemo />,
};

export const States: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Chip>Off</Chip>
      <Chip pressed>On</Chip>
      <Chip disabled>Disabled</Chip>
    </div>
  ),
};
