import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// ─────────────────────────────────────────────────────────────────────────────
// LIB · utils (cn shadcn)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `cn` compatible con shadcn/ui (acepta strings, arrays y objetos
 * condicionales al estilo clsx). Se usa exclusivamente desde los
 * componentes generados en `@/components/ui/*`. El `cn()` de
 * `@/lib/cn` se mantiene para el código existente.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
