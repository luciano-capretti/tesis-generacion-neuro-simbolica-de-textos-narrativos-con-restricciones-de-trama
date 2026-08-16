import type { Meta, StoryObj } from "@storybook/react-vite";

import { Input } from "./input";
import { Textarea } from "./textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

const meta = {
  title: "Shadcn/Input",
  component: Input,
  tags: ["autodocs"],
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-ink">{label}</span>
      {children}
    </label>
  );
}

export const Variantes: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-5">
      <Field label="Caja · default">
        <Input placeholder="Género narrativo…" />
      </Field>
      <Field label="Caja · con valor">
        <Input defaultValue="Realismo mágico" />
      </Field>
      <Field label="Caja · disabled">
        <Input defaultValue="Fantasía" disabled />
      </Field>
      <Field label="Caja · error">
        <Input className="border-danger focus-visible:border-danger" placeholder="Obligatorio" />
      </Field>
      <Field label="Línea (form de Requerimiento)">
        <Input variant="line" placeholder="Título de la historia…" />
      </Field>
      <Field label="Textarea">
        <Textarea
          className="font-serif"
          rows={2}
          defaultValue="En una aldea rodeada de montañas…"
        />
      </Field>
      <Field label="Select">
        <Select>
          <SelectTrigger>
            <SelectValue placeholder="Elegí un modo…" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">Modo 0 · Generación directa</SelectItem>
            <SelectItem value="3">Modo 3 · Composición por ejes</SelectItem>
            <SelectItem value="4">Modo 4 · Composición por atributos</SelectItem>
          </SelectContent>
        </Select>
      </Field>
    </div>
  ),
};
