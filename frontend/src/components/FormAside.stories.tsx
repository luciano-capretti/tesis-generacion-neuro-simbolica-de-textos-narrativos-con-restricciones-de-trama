import type { Meta, StoryObj } from "@storybook/react-vite";

import { FormAside } from "./FormAside";

const steps = [
  { key: "config", label: "Configuración" },
  { key: "plot", label: "Trama" },
  { key: "characters", label: "Personajes" },
  { key: "forma", label: "Forma" },
  { key: "aois", label: "AOIs" },
];

const meta = {
  title: "Form/FormAside",
  component: FormAside,
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <div className="max-w-65">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FormAside>;

export default meta;
type Story = StoryObj<typeof meta>;

// Sección actual = Personajes: dos done (✓), una con anillo accent, dos pendientes.
export const EnCurso: Story = {
  args: { steps, currentKey: "characters", orderNum: "REQ-047", completionPct: 60 },
};

export const Completo: Story = {
  args: { steps, currentKey: "aois", orderNum: "REQ-047", allSectionsComplete: true },
};
