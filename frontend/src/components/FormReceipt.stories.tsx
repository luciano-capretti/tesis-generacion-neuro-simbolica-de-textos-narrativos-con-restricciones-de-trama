import type { Meta, StoryObj } from "@storybook/react-vite";

import { FormReceipt } from "./FormReceipt";

const meta = {
  title: "Form/FormReceipt",
  component: FormReceipt,
  tags: ["autodocs"],
  args: { onClick: () => {} },
  // El recibo es `fixed`; lo encuadramos en un contenedor alto para verlo en su
  // esquina sin que tape los controles de Storybook.
  decorators: [
    (Story) => (
      <div className="relative h-72">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FormReceipt>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Parcial: Story = {
  args: {
    orderNum: "REQ-047",
    summaryLabel: "60% completo",
    viewLabel: "Ver",
    expanded: false,
  },
};

export const Evaluadores: Story = {
  args: {
    orderNum: "EV-012",
    summaryLabel: "100% completo",
    viewLabel: "Ver",
    expanded: false,
  },
};
