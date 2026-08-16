import { useTranslation } from "react-i18next";
import { useTheme } from "../context/ThemeContext";
import { cn } from "../lib/cn";
import { AnimatedThemeToggler } from "./ui/animated-theme-toggler";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · ThemeToggle
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Toggle light/dark. Reusa AnimatedThemeToggler de magicui (clip-path
 * via View Transitions API) y le aplica el skin de pill del DS. La
 * persistencia y el state viven en ThemeContext (`data-theme` + key
 * `tesis:theme` en localStorage); la animación corre en paralelo.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, darkModeEnabled } = useTheme();
  const { t } = useTranslation();

  // En producción el modo oscuro está deshabilitado: no se ofrece el toggle.
  if (!darkModeEnabled) return null;

  const isDark = theme === "dark";
  const aria = isDark
    ? t("theme.switchToLight")
    : t("theme.switchToDark");

  return (
    <AnimatedThemeToggler
      duration={520}
      variant="circle"
      aria-label={aria}
      title={aria}
      className={cn(
        "text-ink-soft inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface",
        "transition duration-150",
        "hover:border-ink hover:bg-bg-sunk hover:text-ink",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        "[&>svg]:h-4 [&>svg]:w-4",
        className,
      )}
    />
  );
}
