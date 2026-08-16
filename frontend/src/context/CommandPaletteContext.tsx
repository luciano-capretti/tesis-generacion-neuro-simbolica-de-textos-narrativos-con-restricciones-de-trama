import {
  createContext,
  useContext,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

// ─────────────────────────────────────────────────────────────────────────────
// CONTEXT · command palette
// ─────────────────────────────────────────────────────────────────────────────

type CommandPaletteValue = {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
};

const CommandPaletteContext = createContext<CommandPaletteValue | null>(null);

/**
 * Estado compartido de apertura de la paleta de comandos (⌘K). Lo levanta
 * del `CommandPalette` para que cualquier consumidor (ej. la caja de búsqueda
 * de la documentación) pueda abrirla sin prop drilling ni eventos globales.
 */
export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ open, setOpen }), [open]);
  return <CommandPaletteContext.Provider value={value}>{children}</CommandPaletteContext.Provider>;
}

// El hook vive junto al Provider (mismo patrón que AuthContext). El disable
// silencia react-refresh: este archivo no es un boundary de fast-refresh.
// eslint-disable-next-line react-refresh/only-export-components
export function useCommandPalette(): CommandPaletteValue {
  const ctx = useContext(CommandPaletteContext);
  if (!ctx) throw new Error("useCommandPalette debe usarse dentro de CommandPaletteProvider");
  return ctx;
}
