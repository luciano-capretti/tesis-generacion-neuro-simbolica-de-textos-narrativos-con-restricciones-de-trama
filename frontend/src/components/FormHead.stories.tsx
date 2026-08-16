import type { Meta, StoryObj } from "@storybook/react-vite";

import { FormHead } from "./FormHead";

const meta = {
  title: "Form/FormHead",
  component: FormHead,
  tags: ["autodocs"],
} satisfies Meta<typeof FormHead>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Requerimiento: Story = {
  args: {
    eyebrow: "Sesión manual",
    title: (
      <>
        Armá tu <em>pedido</em>
      </>
    ),
    sub: "Configurá la trama, los personajes y los ejes para generar un cuento a medida.",
    stamp: {
      label: "Pedido",
      orderNum: "REQ-047",
      totalNum: "REQTOT-0192",
      date: "9 jun 2026",
    },
  },
};

export const Evaluadores: Story = {
  args: {
    eyebrow: "Sesión de evaluación",
    title: (
      <>
        Generá un <em>par</em> para evaluar
      </>
    ),
    sub: "Mismo motor que el pedido, acotado a los modos comparativos del experimento.",
    stamp: {
      label: "Evaluación",
      orderNum: "EV-012",
      totalNum: "EVTOT-0431",
      date: "9 jun 2026",
    },
  },
};
