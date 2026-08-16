import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";

const meta = {
  title: "Shadcn/Accordion",
  component: Accordion,
  tags: ["autodocs"],
} satisfies Meta<typeof Accordion>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { type: "single" },
  render: () => (
    <div className="w-[28rem] rounded-lg border border-line bg-paper px-6 py-4 shadow-sm">
      <p className="mb-2 font-display text-lg font-medium">Preguntas frecuentes</p>
      <Accordion type="single" collapsible defaultValue="generador">
        <AccordionItem value="generador">
          <AccordionTrigger>¿Cómo funciona el generador?</AccordionTrigger>
          <AccordionContent>
            Recibe un plot, personajes y configuración, y devuelve un cuento generado por el LLM
            con el modo (0/3/4) que elijas en el wizard.
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="juez">
          <AccordionTrigger>¿Y el juez LaaJ?</AccordionTrigger>
          <AccordionContent>
            Evalúa cada cuento con las 5 dimensiones de la rúbrica y devuelve scores 1–10 que
            después se correlacionan con la rúbrica humana.
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="pares">
          <AccordionTrigger>¿Cómo se sortea el par?</AccordionTrigger>
          <AccordionContent>
            El runtime elige el pair_type (0v3, 0v4 o 3v4) al inicio de la sesión; el preset solo
            fija plot y AoIs.
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  ),
};
