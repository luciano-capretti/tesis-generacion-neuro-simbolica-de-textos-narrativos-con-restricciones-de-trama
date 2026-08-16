import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "./index";

const meta = {
  title: "Primitives/SectionHeader",
  component: SectionHeader.Root,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof SectionHeader.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <SectionHeader.Root>
      <div>
        <SectionHeader.Title>Mis generaciones</SectionHeader.Title>
        <SectionHeader.Description>12 cuentos</SectionHeader.Description>
      </div>
      <SectionHeader.Actions>
        <Button>Nueva</Button>
      </SectionHeader.Actions>
    </SectionHeader.Root>
  ),
};

export const WithoutDescription: Story = {
  render: () => (
    <SectionHeader.Root>
      <SectionHeader.Title>Configuración</SectionHeader.Title>
      <SectionHeader.Actions>
        <Button variant="outline">Cancelar</Button>
        <Button>Guardar</Button>
      </SectionHeader.Actions>
    </SectionHeader.Root>
  ),
};

export const TitleOnly: Story = {
  render: () => (
    <SectionHeader.Root>
      <SectionHeader.Title>Documentación</SectionHeader.Title>
    </SectionHeader.Root>
  ),
};
