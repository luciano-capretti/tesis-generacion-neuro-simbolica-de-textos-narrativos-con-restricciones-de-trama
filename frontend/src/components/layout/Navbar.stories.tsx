import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router-dom";

import { Navbar } from "./Navbar";

const nav = [
  { to: "/dashboard", label: "Inicio" },
  { to: "/requerimiento", label: "Requerimiento" },
  { to: "/evaluadores", label: "Evaluadores" },
  { to: "/mis-generaciones", label: "Mis generaciones" },
];

const meta = {
  title: "Layout/Navbar",
  component: Navbar,
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <MemoryRouter initialEntries={["/requerimiento"]}>
        <Story />
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof Navbar>;

export default meta;
type Story = StoryObj<typeof meta>;

// Tab activa = /requerimiento (initialEntries). Verificar el fondo ink + aria-current.
export const Desktop: Story = {
  args: { nav, menuOpen: false, onNavigate: () => {} },
};

export const MenuMobile: Story = {
  args: { nav, menuOpen: true, onNavigate: () => {} },
};
