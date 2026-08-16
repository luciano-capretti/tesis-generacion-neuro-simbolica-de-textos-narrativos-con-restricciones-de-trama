import type { Meta, StoryObj } from "@storybook/react-vite";
import { MetricCard } from "./MetricCard";

const meta = {
  title: "Data/MetricCard",
  component: MetricCard,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof MetricCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { label: "Cuentos generados", value: 1289 } };

export const WithTrendUp: Story = {
  args: { label: "Usuarios activos", value: 42, trend: { direction: "up", text: "+8 esta semana" } },
};

export const WithTrendDown: Story = {
  args: { label: "Errores", value: 3, trend: { direction: "down", text: "-67% vs ayer" } },
};

export const WithIcon: Story = {
  args: { label: "Score promedio", value: "7.4", icon: "★" },
};

export const Loading: Story = { args: { label: "Cargando", value: "", isLoading: true } };

export const Grid: Story = {
  args: { label: "", value: "" },
  render: () => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <MetricCard label="Cuentos" value={1289} trend={{ direction: "up", text: "+12%" }} />
      <MetricCard label="Usuarios" value={42} trend={{ direction: "up", text: "+8" }} />
      <MetricCard label="Pares evaluados" value={87} trend={{ direction: "flat", text: "estable" }} />
      <MetricCard label="Errores" value={3} trend={{ direction: "down", text: "-67%" }} />
    </div>
  ),
};
