import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { ModeCards, type ModeCardOption, type ModeCardsProps } from "./ModeCards";

const REQ_OPTIONS: ModeCardOption[] = [
  { id: "0", eyebrow: "Modo 0", name: "Generación directa" },
  { id: "1", eyebrow: "Modo 1", name: "Esquema narrativo asistido" },
  { id: "2", eyebrow: "Modo 2", name: "Pipeline neuro-simbólico" },
  { id: "3", eyebrow: "Modo 3", name: "Composición por ejes" },
  { id: "4", eyebrow: "Modo 4", name: "Composición por atributos" },
];

const EV_OPTIONS: ModeCardOption[] = [
  { id: "3", eyebrow: "Modo 3", name: "Composición por ejes" },
  { id: "4", eyebrow: "Modo 4", name: "Composición por atributos" },
];

function Controlled(args: ModeCardsProps) {
  const [value, setValue] = useState(args.value);
  return <ModeCards {...args} value={value} onChange={setValue} />;
}

const meta = {
  title: "Form/ModeCards",
  component: ModeCards,
  tags: ["autodocs"],
  args: {
    options: REQ_OPTIONS,
    ariaLabel: "Modo de creación",
    value: "4",
    onChange: () => {},
  },
  render: (args) => <Controlled {...args} />,
} satisfies Meta<typeof ModeCards>;

export default meta;
type Story = StoryObj<typeof meta>;

// Requerimiento: 5 fichas, grid responsive.
export const Requerimiento: Story = {
  args: { options: REQ_OPTIONS, value: "4", className: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" },
};

// Evaluadores: 2 fichas.
export const Evaluadores: Story = {
  args: { options: EV_OPTIONS, value: "3", className: "grid-cols-2" },
};

// Fallback: tagline ausente (cuando una traducción no trae "·").
export const SinTagline: Story = {
  args: {
    options: [
      { id: "0", eyebrow: "Modo 0", name: "Generación directa" },
      { id: "1", eyebrow: "Modo 1", name: "Esquema narrativo asistido" },
    ],
    value: "0",
    className: "grid-cols-2",
  },
};
