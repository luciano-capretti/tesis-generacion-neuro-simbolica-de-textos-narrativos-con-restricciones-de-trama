import type { Meta, StoryObj } from "@storybook/react-vite";
import { Panel } from "./Panel";

const meta = {
  title: "Admin/Panel",
  component: Panel,
  decorators: [
    (Story) => (
      <div className="max-w-2xl bg-bg p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Panel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Full: Story = {
  args: {
    eyebrow: "Serie diaria",
    title: (
      <>
        Generaciones <em>y</em> evaluaciones
      </>
    ),
    meta: "últimos 30 días",
    children: (
      <div className="h-32 rounded-sm bg-bg-sunk" aria-hidden />
    ),
  },
};

export const TitleOnly: Story = {
  args: {
    title: <>Por origen</>,
    children: <p className="font-serif text-sm text-ink-soft">Cuerpo del panel.</p>,
  },
};

export const FlushBodyTable: Story = {
  args: {
    eyebrow: "Evaluación pública",
    title: <>Pares generados</>,
    meta: "123 desde el flujo público",
    flushBody: true,
    children: (
      <div className="h-24 bg-bg-sunk" aria-hidden />
    ),
  },
};

export const HeaderEnd: Story = {
  args: {
    eyebrow: "Promedios · rúbrica",
    title: <>Dimensiones por grupo</>,
    headerEnd: (
      <span className="rounded-full bg-ink px-3 py-1 font-mono text-xs text-bg uppercase">
        Modo
      </span>
    ),
    children: <div className="h-32 rounded-sm bg-bg-sunk" aria-hidden />,
  },
};
