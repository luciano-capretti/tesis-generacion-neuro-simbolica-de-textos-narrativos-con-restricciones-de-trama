import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "@/components/ui/button";
import { EmptyState, EmptyIconBook } from "./EmptyState";
import { LoadingState } from "./LoadingState";
import { ErrorState } from "./ErrorState";

const meta = {
  title: "Primitives/States",
  tags: ["autodocs"],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  render: () => (
    <EmptyState.Root className="max-w-md">
      <EmptyState.Icon>{EmptyIconBook}</EmptyState.Icon>
      <EmptyState.Title>Tu biblioteca está en blanco</EmptyState.Title>
      <EmptyState.Description>
        Todavía no generaste cuentos. Empezá tu primera edición y va a aparecer acá.
      </EmptyState.Description>
      <EmptyState.Actions>
        <Button variant="accent">Crear el primero</Button>
      </EmptyState.Actions>
    </EmptyState.Root>
  ),
};

export const Loading: Story = {
  render: () => (
    <LoadingState title="Generando el cuento…" className="max-w-md">
      Armando schema → generando texto → evaluando
    </LoadingState>
  ),
};

export const Error: Story = {
  render: () => (
    <ErrorState
      className="max-w-md"
      title="No se pudo generar"
      description="El modelo no respondió a tiempo. Tu pedido quedó guardado como borrador."
      actions={
        <>
          <Button>Reintentar</Button>
          <Button variant="editorial-ghost">Ver detalle</Button>
        </>
      }
    />
  ),
};
