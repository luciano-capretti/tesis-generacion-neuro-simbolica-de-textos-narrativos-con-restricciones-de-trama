import type { Meta, StoryObj } from "@storybook/react-vite";
import { EvaluatorTopbar } from "./EvaluatorTopbar";

const meta = {
  title: "Evaluator/EvaluatorTopbar",
  component: EvaluatorTopbar,
  tags: ["autodocs"],
  args: { stepIndex: 0, totalSteps: 6, whereLabel: "Consigna", showSkip: false },
} satisfies Meta<typeof EvaluatorTopbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Consigna: Story = {};
export const Generando: Story = { args: { stepIndex: 1, whereLabel: "Generando" } };
export const LeerEvaluar: Story = { args: { stepIndex: 2, whereLabel: "Leer + evaluar" } };
export const Encuesta: Story = {
  args: { stepIndex: 3, whereLabel: "Encuesta", showSkip: true, onSkip: () => {} },
};
export const Gracias: Story = { args: { stepIndex: 4, whereLabel: "Gracias" } };
export const Despedida: Story = { args: { stepIndex: 5, whereLabel: "Despedida" } };
