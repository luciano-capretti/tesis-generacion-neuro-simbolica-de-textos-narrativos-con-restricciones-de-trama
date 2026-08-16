import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router-dom";
import { DetailHeader } from "./DetailHeader";

const meta = {
  title: "Admin/DetailHeader",
  component: DetailHeader,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="max-w-4xl bg-bg p-6">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof DetailHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithMetric: Story = {
  args: {
    backTo: "#",
    backLabel: "Volver a cuentos",
    title: (
      <>
        El aprendiz <em>de botánica</em>
      </>
    ),
    meta: (
      <>
        <span>20260609-155522 · REQ-052</span>
        <span>9 jun 2026 · 12:55</span>
        <span>
          modo <b>0</b>
        </span>
        <span>
          creador <b>gpt-5.4-mini</b>
        </span>
      </>
    ),
    end: (
      <>
        <p className="font-mono text-xs tracking-wider text-ink-mute uppercase">Promedio juez</p>
        <p className="font-display text-5xl text-accent-ink italic">
          9.2<span className="font-mono text-base text-ink-mute">/10</span>
        </p>
      </>
    ),
  },
};

export const TitleAndMeta: Story = {
  args: {
    backTo: "#",
    backLabel: "Volver a usuarios",
    title: (
      <>
        Lucho <em>· perfil</em>
      </>
    ),
    meta: (
      <>
        <span>lucho.capretti@gmail.com</span>
        <span>
          alta <b>16 may 2026</b>
        </span>
        <span>
          <b>52</b> cuentos
        </span>
      </>
    ),
  },
};
