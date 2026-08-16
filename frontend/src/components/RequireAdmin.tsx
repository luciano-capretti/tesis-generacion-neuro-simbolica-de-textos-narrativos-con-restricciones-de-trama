import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { Spinner } from "@/components/primitives";
import type { UserMeResponse } from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · RequireAdmin
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Gate de acceso al panel admin. Lee `users.is_admin` que viene en
 * `/api/me`. Otros admins se autorizan desde el propio panel
 * (PATCH /api/admin/users/:id).
 */
export function RequireAdmin() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg px-4">
        <Spinner aria-hidden />
        <p className="font-serif text-sm text-ink-mute">{t("common.loading")}</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!user.is_admin) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

// PR 4 cleanup: mover isAdmin a lib/auth.ts o hooks/useIsAdmin.ts cuando se
// reorganicen los shells (AdminShell).
// eslint-disable-next-line react-refresh/only-export-components
export function isAdmin(user: UserMeResponse | null | undefined): boolean {
  return Boolean(user?.is_admin);
}
