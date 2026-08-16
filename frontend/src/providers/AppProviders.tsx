import type { ReactNode } from "react";
import { AppToaster } from "@/components";
import { ConfirmProvider } from "@/components/primitives/ConfirmDialog";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { CommandPaletteProvider } from "@/context/CommandPaletteContext";
import { QueryProvider } from "./QueryProvider";

// ─────────────────────────────────────────────────────────────────────────────
// PROVIDERS · composición cross-cutting
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Composición canónica de providers cross-cutting.
 *
 * Orden de afuera hacia adentro:
 * - ThemeProvider: clases `data-theme` en <html>; consumido por todo lo que pinta.
 * - QueryProvider: TanStack Query + devtools. VA ANTES de AuthProvider porque
 *   AuthProvider internamente usa useMe()/useLogout() (hooks de TQ) y necesita
 *   el QueryClient en el contexto.
 * - AuthProvider: estado de sesión derivado de useMe; provee useAuth a hijos.
 *
 * AppToaster vive ADENTRO del árbol: si un toast necesita theme, auth o i18n
 * (caso real: "Sesión expirada" tras 401), ya tiene acceso al contexto.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <QueryProvider>
        <AuthProvider>
          <ConfirmProvider>
            <CommandPaletteProvider>
              {children}
              <AppToaster />
            </CommandPaletteProvider>
          </ConfirmProvider>
        </AuthProvider>
      </QueryProvider>
    </ThemeProvider>
  );
}
