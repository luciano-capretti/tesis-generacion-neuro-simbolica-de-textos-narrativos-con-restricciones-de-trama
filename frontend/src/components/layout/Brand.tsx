import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AppMark } from "@/components/AppMark";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// LAYOUT · Brand
// ─────────────────────────────────────────────────────────────────────────────

interface BrandProps {
  homeTo: string;
  scrolled: boolean;
  menuOpen: boolean;
  onToggleMenu: () => void;
}

export function Brand({ homeTo, scrolled, menuOpen, onToggleMenu }: BrandProps) {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 items-center justify-between gap-3 lg:justify-start">
      <Link to={homeTo} className="flex min-w-0 items-center gap-3.5 text-ink no-underline">
        <AppMark size={scrolled ? 34 : 42} />
        <span
          className={cn(
            "min-w-0 font-display leading-none font-normal tracking-tight text-ink transition-[font-size] duration-200",
            scrolled ? "text-[clamp(18px,1.8vw,22px)]" : "text-[clamp(22px,2.2vw,28px)]",
          )}
        >
          {t("brand.taller")} <em className="text-accent-ink italic">{t("brand.deCuentos")}</em>
        </span>
      </Link>

      <Button
        type="button"
        variant="outline"
        size="icon"
        className="lg:hidden"
        aria-expanded={menuOpen}
        aria-controls="app-main-nav"
        aria-label={menuOpen ? t("common.navMenuClose") : t("common.navMenuToggle")}
        onClick={onToggleMenu}
      >
        <span className="pointer-events-none text-base leading-none text-ink" aria-hidden>
          {menuOpen ? "×" : "≡"}
        </span>
      </Button>
    </div>
  );
}
