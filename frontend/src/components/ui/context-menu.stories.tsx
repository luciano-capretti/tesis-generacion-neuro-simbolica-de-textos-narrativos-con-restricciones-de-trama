import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "./context-menu";

const meta = {
  title: "Shadcn/ContextMenu",
  component: ContextMenu,
  tags: ["autodocs"],
} satisfies Meta<typeof ContextMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Click derecho sobre la card para ver las acciones.</p>
      <ContextMenu>
        <ContextMenuTrigger className="flex h-40 w-72 flex-col items-start justify-between rounded-lg border border-line bg-paper p-5 text-left shadow-sm transition hover:border-accent">
          <span className="font-display text-base font-medium text-ink">El zorro y la liebre</span>
          <span className="text-xs text-muted-foreground">Generado · modo 3 · 2 revisiones</span>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>Marcar favorito</ContextMenuItem>
          <ContextMenuItem>Duplicar</ContextMenuItem>
          <ContextMenuItem>Exportar PDF</ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem className="text-destructive">Eliminar</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </div>
  ),
};
