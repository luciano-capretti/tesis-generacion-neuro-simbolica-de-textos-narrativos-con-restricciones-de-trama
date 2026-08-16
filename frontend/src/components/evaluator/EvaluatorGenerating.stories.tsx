import type { Meta, StoryObj } from "@storybook/react-vite";
import { EvaluatorGenerating } from "./EvaluatorGenerating";

const meta = {
  title: "Evaluator/EvaluatorGenerating",
  component: EvaluatorGenerating,
  tags: ["autodocs"],
  args: { percent: 30 },
} satisfies Meta<typeof EvaluatorGenerating>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Inicio: Story = { args: { percent: 5 } };
export const Medio: Story = { args: { percent: 55 } };
export const Avanzado: Story = { args: { percent: 92 } };
