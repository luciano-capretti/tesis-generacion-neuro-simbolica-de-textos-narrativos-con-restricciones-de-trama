import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, type ReactNode, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// PROVIDERS · TanStack Query
// ─────────────────────────────────────────────────────────────────────────────

// Lazy import: en prod el chunk de devtools no entra al bundle (tree-shake real,
// no solo render condicional).
const ReactQueryDevtools = import.meta.env.DEV
  ? lazy(() =>
      import("@tanstack/react-query-devtools").then((m) => ({
        default: m.ReactQueryDevtools,
      })),
    )
  : null;

/**
 * Defaults explícitos:
 * - `refetchOnMount: "always"` + `staleTime` por query: cada hook declara su
 *   contrato de freshness en vez de heredar magia global. El default de TQ
 *   (refetch si stale, staleTime=0) es ruidoso; `false` es trampa silenciosa.
 * - `refetchOnWindowFocus: false`: la tesis no es Twitter; cambiar de tab no
 *   debe disparar requests.
 * - `retry: 1` en queries: un flap de red ok, no enmascarar bugs reales.
 * - `retry: 0` en mutations: nunca reintentar POST/DELETE silenciosamente.
 */
function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnMount: "always",
        refetchOnWindowFocus: false,
        retry: 1,
        staleTime: 0,
      },
      mutations: {
        retry: 0,
      },
    },
  });
}

export function QueryProvider({ children }: { children: ReactNode }) {
  // useState para que el QueryClient sea estable entre renders pero NO singleton
  // (singleton compartido entre tests rompe aislamiento; en SPA real solo monta 1 vez).
  const [client] = useState(createQueryClient);

  return (
    <QueryClientProvider client={client}>
      {children}
      {ReactQueryDevtools && (
        <Suspense fallback={null}>
          <ReactQueryDevtools initialIsOpen={false} />
        </Suspense>
      )}
    </QueryClientProvider>
  );
}
