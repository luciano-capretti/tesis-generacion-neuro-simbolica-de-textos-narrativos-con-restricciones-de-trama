import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScoreGauge } from "./ScoreGauge";

const meta = {
  title: "Evaluator/ScoreGauge",
  component: ScoreGauge,
  tags: ["autodocs"],
  args: { value: null, label: "Criterio", onChange: () => {} },
} satisfies Meta<typeof ScoreGauge>;

export default meta;
type Story = StoryObj<typeof meta>;

function Controlled({ initial }: { initial: number | null }) {
  const [v, setV] = useState<number | null>(initial);
  return (
    <div className="w-72">
      <ScoreGauge value={v} onChange={setV} label="Criterio" />
    </div>
  );
}

export const SinPuntuar: Story = { render: () => <Controlled initial={null} /> };
export const Parcial: Story = { render: () => <Controlled initial={7} /> };
export const Maximo: Story = { render: () => <Controlled initial={10} /> };
