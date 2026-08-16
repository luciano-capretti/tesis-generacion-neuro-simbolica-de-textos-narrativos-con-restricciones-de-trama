import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "@/components/ui/tooltip";
import { StoryReader } from "./StoryReader";
import type { StoryMark } from "@/types/story-marks";

const STORY =
  "Habia una vez un escarabajo curioso que vivia en el jardin de una vieja casona. Cada manana, antes de que saliera el sol, recorria los senderos buscando gotas de rocio que reflejaran el cielo. Algunos vecinos lo miraban con extraneza; otros, con admiracion. El escarabajo seguia su rutina sin reparar en miradas ajenas.";

const SOME_MARKS: StoryMark[] = [
  {
    id: "m1",
    start: 12,
    end: 28,
    kind: "highlight",
    note: "Buen comienzo evocador",
    color: "yellow",
  },
  {
    id: "m2",
    start: 110,
    end: 140,
    kind: "highlight",
    note: "",
    color: "mint",
  },
];

const meta: Meta<typeof StoryReader> = {
  title: "Story/StoryReader",
  component: StoryReader,
  parameters: { layout: "padded" },
  args: { story: STORY, marks: [] },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof StoryReader>;

export const Empty: Story = {
  args: { story: STORY, marks: [] },
};

export const WithMarks: Story = {
  args: { story: STORY, marks: SOME_MARKS },
};

export const ShortStory: Story = {
  args: { story: "Un cuento muy breve.", marks: [] },
};
