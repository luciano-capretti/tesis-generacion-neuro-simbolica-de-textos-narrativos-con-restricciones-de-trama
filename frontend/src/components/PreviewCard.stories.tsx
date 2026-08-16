import type { Meta, StoryObj } from "@storybook/react-vite";

import { PreviewCard } from "./PreviewCard";

const meta = {
  title: "Home/PreviewCard",
  component: PreviewCard,
  tags: ["autodocs"],
} satisfies Meta<typeof PreviewCard>;

export default meta;
type Story = StoryObj<typeof meta>;

const criteria = [
  { name: "Sentido", value: 8 },
  { name: "Originalidad", value: 10 },
  { name: "Naturalidad", value: 6 },
  { name: "Desarrollo de personajes", value: 8 },
  { name: "Cierre / resolución", value: 8 },
];

const base = {
  badge: "Espécimen",
  category: "Modo 4 · Composición por atributos",
  storyId: "REQ-047",
  title: (
    <>
      El faro que <em>contaba</em> mareas
    </>
  ),
  excerpt:
    "En una aldea rodeada de montañas, el viejo farero anotaba cada marea en un cuaderno que nadie más sabía leer. Una noche el mar trajo algo distinto.",
  criteria,
  avgLabel: "Score · promedio simple",
} as const;

export const ConMarginalia: Story = {
  args: {
    ...base,
    stampOnMount: true,
    notes: [{ quote: "anotaba cada marea", body: "Detalle concreto que ancla el personaje." }],
  },
};

export const SinNotas: Story = {
  args: { ...base },
};
