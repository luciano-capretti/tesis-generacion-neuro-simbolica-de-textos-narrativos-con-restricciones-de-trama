import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/cn";
import { preloadRoute } from "@/lib/routePreload";
import type { NavItem } from "./useNavItems";

// ─────────────────────────────────────────────────────────────────────────────
// LAYOUT · Navbar
// ─────────────────────────────────────────────────────────────────────────────

interface NavbarProps {
  nav: NavItem[];
  menuOpen: boolean;
  onNavigate: () => void;
}

export function Navbar({ nav, menuOpen, onNavigate }: NavbarProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  return (
    <nav
      id="app-main-nav"
      aria-label={t("common.navAria")}
      className={cn(
        "w-full justify-self-center lg:flex lg:w-auto lg:border-x lg:border-line",
        menuOpen
          ? "flex flex-col self-stretch overflow-hidden rounded-md border border-ink bg-surface shadow-md max-lg:flex"
          : "max-lg:hidden",
      )}
    >
      {nav.map((item) => {
        const current = pathname === item.to;
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={current ? "page" : undefined}
            className={cn(
              "px-4 py-2 font-mono text-xxs tracking-widest whitespace-nowrap text-ink-soft uppercase transition-colors",
              "hover:bg-bg-sunk hover:text-ink max-lg:active:bg-bg-sunk",
              "aria-[current=page]:bg-ink aria-[current=page]:text-bg",
              "lg:border-r lg:border-line lg:last:border-r-0",
              menuOpen &&
                "max-lg:border-b max-lg:border-line max-lg:whitespace-normal max-lg:last:border-b-0",
            )}
            onClick={onNavigate}
            onMouseEnter={() => preloadRoute(item.to)}
            onFocus={() => preloadRoute(item.to)}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
