import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "@/components/ui/input";
import { Field } from "./Field";
import { FormRow } from "./FormRow";

const meta = {
  title: "Primitives/FormRow",
  component: FormRow,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof FormRow>;

export default meta;
type Story = StoryObj<typeof meta>;

function FieldPlaceholder({ label }: { label: string }) {
  return (
    <Field.Root>
      <Field.Label>{label}</Field.Label>
      <Field.Control>
        <Input placeholder={label} />
      </Field.Control>
    </Field.Root>
  );
}

export const TwoCols: Story = {
  args: { cols: 2 },
  render: (args) => (
    <FormRow {...args}>
      <FieldPlaceholder label="Nombre" />
      <FieldPlaceholder label="Apellido" />
    </FormRow>
  ),
};

export const ThreeCols: Story = {
  args: { cols: 3 },
  render: (args) => (
    <FormRow {...args}>
      <FieldPlaceholder label="Ciudad" />
      <FieldPlaceholder label="Provincia" />
      <FieldPlaceholder label="País" />
    </FormRow>
  ),
};

export const OneCol: Story = {
  args: { cols: 1 },
  render: (args) => (
    <FormRow {...args}>
      <FieldPlaceholder label="Email" />
    </FormRow>
  ),
};
