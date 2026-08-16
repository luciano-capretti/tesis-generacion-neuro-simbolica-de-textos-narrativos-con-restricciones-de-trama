import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReadingProgress } from "./ReadingProgress";

/**
 * La barra real es `position: fixed`; en el story la envolvemos en un
 * contenedor `relative` y forzamos el ancho con `value` para verla.
 */
const meta = {
  title: "Documentacion/ReadingProgress",
  component: ReadingProgress,
  decorators: [
    (Story) => (
      <div className="relative h-12 w-full overflow-hidden rounded-md border border-line bg-surface [&_.fixed]:absolute">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ReadingProgress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Start: Story = { args: { value: 8 } };
export const Half: Story = { args: { value: 50 } };
export const Complete: Story = { args: { value: 100 } };
