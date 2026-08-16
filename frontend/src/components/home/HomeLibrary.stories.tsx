import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router-dom";

import { HomeLibrary } from "./HomeLibrary";

const meta = {
  title: "Home/HomeLibrary",
  component: HomeLibrary,
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="max-w-5xl">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof HomeLibrary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
