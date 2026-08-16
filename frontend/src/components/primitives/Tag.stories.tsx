import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tag } from "./Tag";

const meta = {
  title: "Primitives/Tag",
  component: Tag,
  tags: ["autodocs"],
} satisfies Meta<typeof Tag>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AllTones: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Tag tone="info">Info</Tag>
      <Tag tone="success">Activo</Tag>
      <Tag tone="warning">Pendiente</Tag>
      <Tag tone="danger">Eliminado</Tag>
      <Tag tone="neutral">Sin estado</Tag>
      <Tag tone="solid">Admin</Tag>
    </div>
  ),
};

export const Shapes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Tag tone="neutral">default (rounded-md)</Tag>
      <Tag tone="neutral" shape="pill">
        pill (rounded-full)
      </Tag>
      <Tag tone="solid" shape="pill">
        solid pill
      </Tag>
    </div>
  ),
};

export const Neutral: Story = { args: { children: "Sin estado", tone: "neutral" } };
export const Info: Story = { args: { children: "Borrador", tone: "info" } };
export const Success: Story = { args: { children: "Activo", tone: "success" } };
export const Warning: Story = { args: { children: "Pendiente", tone: "warning" } };
export const Danger: Story = { args: { children: "Eliminado", tone: "danger" } };
