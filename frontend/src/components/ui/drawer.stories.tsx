import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "./drawer";

const meta = {
  title: "Shadcn/Drawer",
  component: Drawer,
  tags: ["autodocs"],
} satisfies Meta<typeof Drawer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Drawer open>
      <DrawerTrigger asChild>
        <Button>Abrir drawer</Button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle className="font-display text-xl">Configuración</DrawerTitle>
          <DrawerDescription>
            Ajustes que se aplican solo a esta generación; no quedan guardados.
          </DrawerDescription>
        </DrawerHeader>
        <div className="px-4 pb-4 text-sm text-muted-foreground">
          (slot de contenido del drawer)
        </div>
        <DrawerFooter>
          <Button>Aplicar</Button>
          <Button variant="outline">Cancelar</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  ),
};
