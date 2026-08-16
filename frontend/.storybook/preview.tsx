import type { Preview } from "@storybook/react-vite";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "../src/context/AuthContext";
import "../src/index.css";
import "../src/i18n";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
});

// Aplica data-theme en <html> (mismo mecanismo que la app) para verificar
// cada componente en claro y oscuro desde la toolbar de Storybook. El archivo
// es config de Storybook (export default `preview`), no un boundary de
// fast-refresh, así que el wrapper convive con el config.
// eslint-disable-next-line react-refresh/only-export-components
function ThemeWrapper({ theme, children }: { theme: string; children: React.ReactNode }) {
  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return <div className="min-h-screen bg-bg p-6 text-ink antialiased">{children}</div>;
}

// Sin MemoryRouter global: las stories que necesitan router (Pagination,
// Breadcrumb) wrappean su propio router (MemoryRouter o
// createMemoryRouter+RouterProvider). Asi no se anidan Routers cuando una
// story trae uno para data-router.
const preview: Preview = {
  decorators: [
    (Story, context) => (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ThemeWrapper theme={context.globals.theme ?? "light"}>
            <Story />
          </ThemeWrapper>
        </AuthProvider>
      </QueryClientProvider>
    ),
  ],
  globalTypes: {
    theme: {
      description: "Tema",
      defaultValue: "light",
      toolbar: {
        title: "Tema",
        icon: "circlehollow",
        items: [
          { value: "light", title: "Claro" },
          { value: "dark", title: "Oscuro" },
        ],
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    backgrounds: { disable: true },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },

    a11y: {
      test: "todo",
    },
  },
};

export default preview;
