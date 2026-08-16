import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { ConfirmContext } from "./context";
import { ConfirmDialog } from "./ConfirmDialog";
import type { ConfirmActions, ConfirmContextValue, ConfirmOptions, ConfirmState } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · ConfirmProvider
// ─────────────────────────────────────────────────────────────────────────────

// Montado en AppProviders debajo de AuthProvider; el Router queda arriba
// para que useConfirm() funcione desde dentro de cualquier page.
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ConfirmState>({ open: false, options: null });
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const request = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setState({ open: true, options });
    });
  }, []);

  const resolve = useCallback((value: boolean) => {
    resolverRef.current?.(value);
    resolverRef.current = null;
    setState({ open: false, options: null });
  }, []);

  const actions = useMemo<ConfirmActions>(() => ({ request, resolve }), [request, resolve]);
  const value = useMemo<ConfirmContextValue>(() => ({ state, actions }), [state, actions]);

  return (
    <ConfirmContext value={value}>
      {children}
      <ConfirmDialog />
    </ConfirmContext>
  );
}
