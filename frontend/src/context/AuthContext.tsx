import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { qk } from "@/api/keys";
import { useMe } from "@/api/queries/auth";
import { useLogout } from "@/api/mutations/auth";
import type { UserMeResponse } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// CONTEXT · auth
// ─────────────────────────────────────────────────────────────────────────────

type AuthState = {
  user: UserMeResponse | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

/**
 * AuthProvider deriva el estado de sesion de TanStack Query (`useMe`).
 * Mantiene la API publica `{ user, loading, refresh, logout }` para que los
 * consumidores no cambien. Es un thin wrapper sobre el query/mutation hooks.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  // 401 = no hay sesion (no es error real); silenciamos retry para no
  // disparar requests fantasma cada vez que el usuario aterriza sin login.
  const me = useMe({ retry: false });
  const logoutMutation = useLogout();

  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: qk.auth.me() });
  }, [qc]);

  const logout = useCallback(async () => {
    await logoutMutation.mutateAsync();
  }, [logoutMutation]);

  // Tratar 401 como "no autenticado" (data=null), no como error visible.
  const user: UserMeResponse | null = me.data ?? null;

  const value = useMemo<AuthState>(
    () => ({ user, loading: me.isLoading, refresh, logout }),
    [user, me.isLoading, refresh, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// PR 3 cleanup: mover useAuth a hooks/useAuth.ts y borrar el disable.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe usarse dentro de AuthProvider");
  }
  return ctx;
}
