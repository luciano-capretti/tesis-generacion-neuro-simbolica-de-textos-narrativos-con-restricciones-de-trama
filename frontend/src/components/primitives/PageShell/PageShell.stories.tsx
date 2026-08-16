import type { Meta, StoryObj } from "@storybook/react-vite";
import { I18nextProvider } from "react-i18next";
import i18n from "@/i18n";
import { PageShell } from "./PageShell";

const meta = {
  title: "Layout/PageShell",
  component: PageShell,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <I18nextProvider i18n={i18n}>
        <Story />
      </I18nextProvider>
    ),
  ],
} satisfies Meta<typeof PageShell>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    children: (
      <p className="m-0 max-w-prose text-ink-soft">
        Story mínima para que Storybook y el docgen de Vite encuentren archivos
        <code className="font-mono text-ink">*.stories.tsx</code>.
      </p>
    ),
  },
};
