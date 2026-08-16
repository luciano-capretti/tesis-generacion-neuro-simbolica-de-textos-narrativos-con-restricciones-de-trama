import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "@/components/ui/input";
import { Field, Input as SkinInput, Textarea as SkinTextarea } from "./index";

const meta = {
  title: "Primitives/Field",
  component: Field.Root,
  tags: ["autodocs"],
} satisfies Meta<typeof Field.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { children: null },
  render: () => (
    <div className="w-80">
      <Field.Root>
        <Field.Label>Email</Field.Label>
        <Field.Description>Usaremos este email para login.</Field.Description>
        <Field.Control>
          <Input type="email" placeholder="tu@correo.com" />
        </Field.Control>
      </Field.Root>
    </div>
  ),
};

export const WithError: Story = {
  args: { children: null },
  render: () => (
    <div className="w-80">
      <Field.Root>
        <Field.Label>Email</Field.Label>
        <Field.Description>Usaremos este email para login.</Field.Description>
        <Field.Control>
          <Input type="email" defaultValue="invalid" />
        </Field.Control>
        <Field.Error>Email inválido</Field.Error>
      </Field.Root>
    </div>
  ),
};

export const WithoutDescription: Story = {
  args: { children: null },
  render: () => (
    <div className="w-80">
      <Field.Root>
        <Field.Label>Nombre</Field.Label>
        <Field.Control>
          <Input placeholder="Tu nombre" />
        </Field.Control>
      </Field.Root>
    </div>
  ),
};

export const Inset: Story = {
  args: { children: null },
  render: () => (
    <div className="grid w-96 gap-6">
      <Field.Root variant="inset">
        <Field.Label>Correo</Field.Label>
        <Field.Control>
          <SkinInput type="email" placeholder="tu@correo.com" />
        </Field.Control>
      </Field.Root>
      <Field.Root variant="inset">
        <Field.Label>Título</Field.Label>
        <Field.Control>
          <SkinInput placeholder="Con error abajo" />
        </Field.Control>
        <Field.Error>Campo requerido</Field.Error>
      </Field.Root>
      <Field.Root variant="inset">
        <Field.Label>Nota</Field.Label>
        <Field.Control>
          <SkinTextarea placeholder="Textarea inset" rows={3} />
        </Field.Control>
        <Field.Description>Texto de ayuda debajo de la caja.</Field.Description>
      </Field.Root>
    </div>
  ),
};
