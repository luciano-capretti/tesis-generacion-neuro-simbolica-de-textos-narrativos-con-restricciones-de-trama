import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { FlowCard } from "./FlowCard";

const meta = {
  title: "Home/FlowCard",
  component: FlowCard,
  tags: ["autodocs"],
} satisfies Meta<typeof FlowCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Seleccionada: Story = {
  args: {
    idx: "00",
    title: "Crear tu propia historia",
    description: "Armás la trama, los personajes y el arco; el modelo escribe el cuento.",
    ctaLabel: "Empezar",
    ctaHint: "Flujo elegido",
    selected: true,
  },
};

export const SinSeleccionar: Story = {
  args: {
    idx: "01",
    title: "Correr un experimento",
    description: "Un experimento prearmado del backend, con la consigna ya definida.",
    ctaLabel: "Empezar",
    ctaHint: "Flujo elegido",
    selected: false,
  },
};

export const Grupo: Story = {
  args: { idx: "00", title: "Crear tu propia historia", description: "" },
  render: () => {
    const Demo = () => {
      const [sel, setSel] = useState<"a" | "b">("a");
      return (
        <div role="radiogroup" aria-label="Flujos" className="grid max-w-xl gap-2">
          <FlowCard
            idx="00"
            title="Crear tu propia historia"
            description="Armás la trama, los personajes y el arco."
            ctaLabel="Empezar"
            ctaHint="Flujo elegido"
            selected={sel === "a"}
            onSelect={() => setSel("a")}
          />
          <FlowCard
            idx="01"
            title="Correr un experimento"
            description="Un experimento prearmado del backend."
            ctaLabel="Empezar"
            ctaHint="Flujo elegido"
            selected={sel === "b"}
            onSelect={() => setSel("b")}
          />
        </div>
      );
    };
    return <Demo />;
  },
};
