import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/context/AuthContext";

// ─────────────────────────────────────────────────────────────────────────────
// LAYOUT · useNavItems
// ─────────────────────────────────────────────────────────────────────────────

export interface NavItem {
  to: string;
  label: string;
}

/**
 * Items de navegación del header + resolución de `homeTo`.
 *
 * `/` es el evaluador público (anónimo); los usuarios logueados tienen su Home
 * en `/dashboard`. El logo y el item "Inicio" deben respetar esa separación para
 * que clickear la marca tras login no caiga en el flujo público.
 */
export function useNavItems(navProp?: NavItem[]): { nav: NavItem[]; homeTo: string } {
  const { t } = useTranslation();
  const { user } = useAuth();

  // Orden lógico: primero los flujos, después generaciones como paso posterior
  // al trabajo diario, y la documentación al final.
  const defaultNav = useMemo<NavItem[]>(
    () => [
      { to: "/", label: t("nav.home") },
      { to: "/requerimiento", label: t("nav.requirements") },
      { to: "/evaluadores", label: t("nav.evaluators") },
      { to: "/evaluacion", label: t("nav.evaluation") },
      { to: "/mis-generaciones", label: t("nav.myStories") },
      { to: "/documentacion", label: t("nav.docs") },
    ],
    [t],
  );

  const homeTo = user ? "/dashboard" : "/";

  const nav = useMemo<NavItem[]>(
    () => (navProp ?? defaultNav).map((item) => (item.to === "/" ? { ...item, to: homeTo } : item)),
    [navProp, defaultNav, homeTo],
  );

  return { nav, homeTo };
}
