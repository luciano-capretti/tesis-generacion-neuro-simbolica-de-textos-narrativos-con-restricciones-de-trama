import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, AlertDescription, AlertTitle } from "./alert";

const meta = {
  title: "Shadcn/Alert",
  component: Alert,
  tags: ["autodocs"],
} satisfies Meta<typeof Alert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AllVariants: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-3">
      <Alert variant="default">
        <AlertTitle>Neutral</AlertTitle>
        <AlertDescription>Mensaje informativo con tokens del DS.</AlertDescription>
      </Alert>
      <Alert variant="danger">
        <AlertDescription>No se pudo generar el cuento.</AlertDescription>
      </Alert>
      <Alert variant="success">
        <AlertDescription>Cambios guardados.</AlertDescription>
      </Alert>
      <Alert variant="info">
        <AlertDescription>
          <strong>Ejecutando experimento</strong> — los campos se llenaron desde el backend.
        </AlertDescription>
      </Alert>
      <Alert variant="warning">
        <AlertDescription>El juez tardó más de lo normal en esta corrida.</AlertDescription>
      </Alert>
    </div>
  ),
};

export const Info: Story = {
  render: () => (
    <Alert variant="info" className="max-w-md">
      <AlertDescription>Los campos se llenaron desde el backend.</AlertDescription>
    </Alert>
  ),
};

export const Warning: Story = {
  render: () => (
    <Alert variant="warning" className="max-w-md">
      <AlertDescription>Faltan criterios por puntuar antes de enviar.</AlertDescription>
    </Alert>
  ),
};

export const Danger: Story = {
  render: () => (
    <Alert variant="danger" className="max-w-md">
      <AlertDescription>No se pudo generar el cuento.</AlertDescription>
    </Alert>
  ),
};

export const Success: Story = {
  render: () => (
    <Alert variant="success" className="max-w-md">
      <AlertDescription>Cambios guardados.</AlertDescription>
    </Alert>
  ),
};
