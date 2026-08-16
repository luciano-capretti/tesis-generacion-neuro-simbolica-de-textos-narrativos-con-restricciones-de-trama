import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/components/ui/button";
import { EmptyState, EmptyIconBook } from "./index";

const meta = {
  title: "Primitives/EmptyState",
  component: EmptyState.Root,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof EmptyState.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <EmptyState.Root>
      <EmptyState.Icon>{EmptyIconBook}</EmptyState.Icon>
      <EmptyState.Title>Sin generaciones</EmptyState.Title>
      <EmptyState.Description>Tu primera generación aparecerá acá.</EmptyState.Description>
      <EmptyState.Actions>
        <Button>Nueva generación</Button>
      </EmptyState.Actions>
    </EmptyState.Root>
  ),
};

export const WithoutActions: Story = {
  render: () => (
    <EmptyState.Root>
      <EmptyState.Icon>{EmptyIconBook}</EmptyState.Icon>
      <EmptyState.Title>No hay resultados</EmptyState.Title>
      <EmptyState.Description>Probá con otros filtros.</EmptyState.Description>
    </EmptyState.Root>
  ),
};

export const Plain: Story = {
  render: () => (
    <EmptyState.RootPlain>
      <EmptyState.Title>Vacío</EmptyState.Title>
      <EmptyState.Description>Variante sin card wrapper.</EmptyState.Description>
    </EmptyState.RootPlain>
  ),
};
