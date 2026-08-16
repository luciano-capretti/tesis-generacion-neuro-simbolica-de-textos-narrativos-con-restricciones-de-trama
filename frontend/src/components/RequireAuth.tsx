import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { Spinner } from "@/components/primitives";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · RequireAuth
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Envuelve rutas que exigen sesión. Si no hay usuario, redirige a `/login`
 * (pantalla unificada con bienvenida y formularios), guardando `state.from`.
 */
export function RequireAuth() {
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

  return <Outlet />;
}
