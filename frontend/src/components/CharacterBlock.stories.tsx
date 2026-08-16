import type { Meta, StoryObj } from "@storybook/react-vite";

import { CharacterBlock } from "./CharacterBlock";

const traits = { valentia: 4, carisma: 3, bondad: 5, astucia: 4, maldad: 1 };

const meta = {
  title: "Form/CharacterBlock",
  component: CharacterBlock,
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <ul className="max-w-190 list-none p-0">
        <Story />
      </ul>
    ),
  ],
  args: {
    idx: 1,
    name: "Aurelia",
    role: "la aprendiz de botánica",
    traits,
    gender: "f",
    onNameChange: () => {},
    onRoleChange: () => {},
    onTraitChange: () => {},
    onGenderChange: () => {},
    onRemove: () => {},
    onToggleProtagonist: () => {},
  },
} satisfies Meta<typeof CharacterBlock>;

export default meta;
type Story = StoryObj<typeof meta>;

// Protagonista (borde accent + estrella activa) con rasgos (barras pico-accent).
export const Protagonista: Story = {
  args: { isProtagonist: true, showTraits: true },
};

// Secundario sin rasgos (modos 0–3): solo header editable + género.
export const SinRasgos: Story = {
  args: { name: "Teo", role: "su hermano menor", gender: "m", showTraits: false },
};
