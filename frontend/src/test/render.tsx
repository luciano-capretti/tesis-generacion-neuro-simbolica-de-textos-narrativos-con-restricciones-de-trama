import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderOptions } from "@testing-library/react";
import { type ReactElement, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · render con providers
// ─────────────────────────────────────────────────────────────────────────────

interface RenderWithProvidersOptions extends Omit<RenderOptions, "wrapper"> {
  route?: string;
  queryClient?: QueryClient;
}

/**
 * Render con providers minimos para tests:
 * - QueryClient fresh por test (sin cache cross-test).
 * - MemoryRouter para hooks de react-router.
 *
 * No incluye ThemeProvider/AuthProvider porque los tests unitarios mockean MSW
 * y no necesitan estado de sesion real. Si un test los necesita, los agrega
 * manualmente.
 */
export function renderWithProviders(
  ui: ReactElement,
  { route = "/", queryClient, ...rest }: RenderWithProvidersOptions = {},
) {
  const client =
    queryClient ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false },
      },
    });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
      </QueryClientProvider>
    );
  }

  return { ...render(ui, { wrapper: Wrapper, ...rest }), queryClient: client };
}
