import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { TemperatureDial, type TemperatureDialProps } from "./TemperatureDial";

function Controlled(args: TemperatureDialProps) {
  const [value, setValue] = useState(args.value);
  return <TemperatureDial {...args} value={value} onChange={setValue} />;
}

const meta = {
  title: "Form/TemperatureDial",
  component: TemperatureDial,
  tags: ["autodocs"],
  args: {
    value: 0.7,
    onChange: () => {},
    label: "Temperatura",
    minLabel: "determinista",
    maxLabel: "creativo",
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
  render: (args) => <Controlled {...args} />,
} satisfies Meta<typeof TemperatureDial>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { value: 0.7 } };

export const Determinista: Story = { args: { value: 0 } };

export const Creativo: Story = { args: { value: 2 } };
