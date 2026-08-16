import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";

const meta = {
  title: "Shadcn/Button",
  component: Button,
  tags: ["autodocs"],
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

// Mapeo del handoff: primary≈default (ink) · accent · ghost≈editorial-ghost.
export const Variantes: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button>Generar cuento</Button>
        <Button variant="accent">Confirmar</Button>
        <Button variant="editorial-ghost">Guardar borrador</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm">Pequeño</Button>
        <Button>Mediano</Button>
        <Button size="lg">Grande</Button>
        <Button>
          Empezar <span className="font-display italic">→</span>
        </Button>
      </div>
    </div>
  ),
};

export const Editoriales: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="letterpress">Generar</Button>
      <Button variant="accent">Enviar</Button>
      <Button variant="editorial-ghost">Cancelar</Button>
      <Button variant="pager">‹</Button>
      <Button variant="fab">+</Button>
    </div>
  ),
};

export const Estados: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button>Default</Button>
      <Button disabled>Disabled</Button>
      <Button variant="accent" disabled>
        Accent disabled
      </Button>
    </div>
  ),
};
