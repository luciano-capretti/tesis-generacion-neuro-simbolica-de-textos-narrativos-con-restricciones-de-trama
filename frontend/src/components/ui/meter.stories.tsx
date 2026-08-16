import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";

import { Meter } from "./meter";

const meta = {
  title: "Shadcn/Meter",
  component: Meter,
  tags: ["autodocs"],
} satisfies Meta<typeof Meter>;

export default meta;
type Story = StoryObj<typeof meta>;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex max-w-[280px] items-center justify-between gap-4">
      <span className="text-sm">{label}</span>
      {children}
    </div>
  );
}

export const Rubrica: Story = {
  args: { value: 6, max: 10 },
  render: () => (
    <div className="flex flex-col gap-4">
      <Row label="Sin puntuar">
        <Meter value={0} max={10} label="Sin puntuar" />
      </Row>
      <Row label="Parcial · 6">
        <Meter value={6} max={10} label="Parcial, 6 de 10" />
      </Row>
      <Row label="Completo · 10">
        <Meter value={10} max={10} label="Completo, 10 de 10" />
      </Row>
    </div>
  ),
};

export const Atributos: Story = {
  args: { value: 3, max: 5 },
  render: () => (
    <div className="flex flex-col gap-4">
      <Row label="Valentía · 3">
        <Meter value={3} max={5} className="max-w-[120px]" label="Valentía, 3 de 5" />
      </Row>
      <Row label="Astucia · 5">
        <Meter value={5} max={5} className="max-w-[120px]" label="Astucia, 5 de 5" />
      </Row>
    </div>
  ),
};

function InteractivoDemo() {
  const [value, setValue] = React.useState(0);
  return (
    <div className="flex max-w-[280px] flex-col gap-2">
      <Meter
        value={value}
        max={10}
        interactive
        onValueChange={setValue}
        label="Puntuá esta dimensión"
      />
      <span className="font-mono text-xxs text-ink-mute">
        valor: {value} · click o flechas ←/→
      </span>
    </div>
  );
}

export const Interactivo: Story = {
  args: { value: 0, max: 10 },
  render: () => <InteractivoDemo />,
};
