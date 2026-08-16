import type { Meta, StoryObj } from "@storybook/react-vite";
import { SendBar } from "./SendBar";

const meta = {
  title: "Evaluator/SendBar",
  component: SendBar,
  tags: ["autodocs"],
  args: { done: 0, total: 10, canSubmit: false, onSubmit: () => {} },
} satisfies Meta<typeof SendBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Vacia: Story = {};
export const Parcial: Story = { args: { done: 6 } };
export const Lista: Story = { args: { done: 10, canSubmit: true } };
export const Enviando: Story = { args: { done: 10, canSubmit: true, submitting: true } };
