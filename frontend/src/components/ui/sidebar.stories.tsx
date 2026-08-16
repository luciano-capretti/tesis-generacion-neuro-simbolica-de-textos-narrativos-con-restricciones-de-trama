import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "./sidebar";

const meta = {
  title: "Shadcn/Sidebar",
  component: Sidebar,
  tags: ["autodocs"],
} satisfies Meta<typeof Sidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  // Sidebar de shadcn asume layout de página completa (h-svh, flex). El
  // wrapper forza min-h y display flex; el [&>*]:!min-h-full propaga la
  // altura al SidebarProvider interno.
  render: () => (
    <div className="flex h-[520px] w-full overflow-hidden rounded-md border border-line [&>*]:!min-h-full">
      <SidebarProvider>
        <Sidebar>
          <SidebarHeader>
            <p className="px-2 text-sm font-medium">Admin</p>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Métricas</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton>Overview</SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton>Usuarios</SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
        <SidebarInset>
          <header className="flex items-center gap-3 border-b border-line bg-paper px-4 py-3">
            <SidebarTrigger />
            <p className="text-sm font-medium text-ink">Dashboard</p>
          </header>
          <div className="flex-1 bg-bg-sunk p-6">
            <p className="text-sm text-ink-mute">Contenido de la página</p>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </div>
  ),
};
