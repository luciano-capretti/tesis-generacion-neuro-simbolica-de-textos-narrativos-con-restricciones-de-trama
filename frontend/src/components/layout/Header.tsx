import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "@/lib/cn";
import { Brand } from "./Brand";
import { Navbar } from "./Navbar";
import { UserMenu } from "./UserMenu";
import { useIsScrolled } from "./useIsScrolled";
import { useNavItems, type NavItem } from "./useNavItems";

// ─────────────────────────────────────────────────────────────────────────────
// LAYOUT · Header
// ─────────────────────────────────────────────────────────────────────────────

interface HeaderProps {
  nav?: NavItem[];
}

export function Header({ nav: navProp }: HeaderProps) {
  const { pathname } = useLocation();
  const { nav, homeTo } = useNavItems(navProp);
  const [menuOpen, setMenuOpen] = useState(false);
  const scrolled = useIsScrolled();

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 mb-4 flex flex-col gap-4 border-b print:hidden lg:grid lg:grid-cols-[auto_1fr_auto] lg:items-center lg:gap-6",
        // Cancelar el padding lateral de PageShell (full-bleed) y el padding
        // superior para que el header siempre toque el tope del viewport, aun
        // cuando scrollY = 0.
        "-mx-4 -mt-8 px-4 sm:-mx-6 sm:-mt-10 sm:px-6 lg:-mx-10 lg:px-10 xl:-mx-14 xl:px-14 2xl:-mx-20 2xl:px-20",
        "transition-[padding,border-color,background,box-shadow] duration-200",
        scrolled
          ? "border-ink bg-bg/92 pt-2.5 pb-2.5 shadow-[0_1px_0_var(--color-line)] backdrop-blur supports-[backdrop-filter]:bg-bg/80"
          : "border-ink-faint bg-bg pt-3 pb-3",
      )}
    >
      <Brand
        homeTo={homeTo}
        scrolled={scrolled}
        menuOpen={menuOpen}
        onToggleMenu={() => setMenuOpen((o) => !o)}
      />
      <Navbar nav={nav} menuOpen={menuOpen} onNavigate={() => setMenuOpen(false)} />
      <UserMenu />
    </header>
  );
}
