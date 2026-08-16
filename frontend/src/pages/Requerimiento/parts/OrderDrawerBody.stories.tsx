import type { Meta, StoryObj } from "@storybook/react-vite";
import { useForm } from "react-hook-form";

import type { StoryRequestForm } from "@/schemas/story-request";
import type { AoiInfo } from "@/types/api";
import { INITIAL_CHARS } from "../shared";
import { OrderDrawerBody } from "./PreviewPanel";

const aois: AoiInfo[] = [
  { id: "1", name: "Naturaleza", description: "aoi-01 · paisaje" } as AoiInfo,
  { id: "2", name: "Vínculo", description: "aoi-04 · hermanos" } as AoiInfo,
];

const DEFAULTS: StoryRequestForm = {
  mode: "4",
  model: "gpt-5.4-mini",
  judgeModel: "gemini-3.1-pro-preview",
  generationMethod: "",
  strategyBase: "sequential",
  temperature: 0.7,
  genre: "Realismo mágico",
  arc: "viaje",
  plotText:
    "En una aldea rodeada de montañas, un aprendiz de botánica descubre que las flores del valle reaccionan a la música.",
  storyTitle: "",
  chars: INITIAL_CHARS,
  activeAoiNames: ["Naturaleza", "Vínculo"],
  selectedInterleavingPresetId: null,
};

// Render dentro del marco del drawer (~460px) para validar el cuerpo aislado.
function Harness({ values }: { values: StoryRequestForm }) {
  const form = useForm<StoryRequestForm>({ defaultValues: values });
  return (
    <div className="w-115 border border-line bg-surface-raised p-6">
      <OrderDrawerBody
        form={form}
        modeLabel="Modo 4 · Composición por atributos"
        activeAoisArr={aois}
      />
    </div>
  );
}

const meta = {
  title: "Form/OrderDrawerBody",
  component: Harness,
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

// Modo 4: muestra elenco con stat-strips de rasgos.
export const Mode4: Story = {
  args: { values: DEFAULTS },
};

// Modo 0: solo pares + trama (sin elenco ni AOIs).
export const Mode0: Story = {
  args: { values: { ...DEFAULTS, mode: "0", activeAoiNames: [] } },
};
