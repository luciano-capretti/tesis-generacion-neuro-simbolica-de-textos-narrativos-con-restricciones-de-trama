import { useCallback, useMemo } from "react";
import { ChevronDown, KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/cn";
import { isAdmin } from "@/components/RequireAdmin";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// ─────────────────────────────────────────────────────────────────────────────
// LAYOUT · UserMenu
// ─────────────────────────────────────────────────────────────────────────────

export function UserMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, loading, logout } = useAuth();

  const userInitial = useMemo(
    () => (user?.display_name || user?.email || "?").trim().charAt(0).toUpperCase(),
    [user?.display_name, user?.email],
  );
  const userIsAdmin = isAdmin(user);

  const handleLogout = useCallback(async () => {
    await logout();
    navigate("/login");
  }, [logout, navigate]);

  const goAdmin = useCallback(() => navigate("/admin"), [navigate]);
  const goChangePassword = useCallback(() => navigate("/cuenta/contrasena"), [navigate]);

  return (
    <div className="flex flex-wrap items-center justify-end gap-3 text-xs">
      <ThemeToggle />
      {loading ? (
        <span className="text-ink-mute">{t("common.loading")}</span>
      ) : user ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("nav.userMenuAria")}
            className={cn(
              "text-ink-soft inline-flex h-9 items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3 pl-1 text-xs font-medium tracking-tight",
              "transition-colors duration-150",
              "hover:border-ink hover:bg-bg-sunk hover:text-ink",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              "data-[state=open]:border-ink data-[state=open]:bg-bg-sunk data-[state=open]:text-ink",
            )}
          >
            <span
              aria-hidden
              className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-ink font-mono text-xxs font-medium text-bg"
            >
              {userInitial}
            </span>
            <span className="max-w-40 truncate">{user.display_name || user.email}</span>
            <ChevronDown className="h-3.5 w-3.5 text-ink-mute" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            sideOffset={8}
            className="min-w-60 rounded-md border-line bg-surface p-1 shadow-lg"
          >
            <DropdownMenuLabel className="px-3 pt-2 pb-1">
              <p className="truncate font-mono text-xxs font-medium tracking-caps text-ink-mute uppercase">
                {user.display_name ? user.email : t("nav.userMenuAria")}
              </p>
              <p className="mt-0.5 truncate font-serif text-sm leading-tight font-normal text-ink">
                {user.display_name || user.email}
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-line-soft" />
            {userIsAdmin ? (
              <DropdownMenuItem
                onSelect={goAdmin}
                className="flex items-center gap-2.5 px-3 py-2 text-xs text-ink focus:bg-bg-sunk"
              >
                <ShieldCheck className="h-4 w-4 text-accent-ink" aria-hidden />
                <span className="font-medium">{t("nav.admin")}</span>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              onSelect={goChangePassword}
              className="flex items-center gap-2.5 px-3 py-2 text-xs text-ink focus:bg-bg-sunk"
            >
              <KeyRound className="h-4 w-4 text-ink-mute" aria-hidden />
              <span>{t("nav.changePassword")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => void handleLogout()}
              className="flex items-center gap-2.5 px-3 py-2 text-xs text-ink focus:bg-bg-sunk"
            >
              <LogOut className="h-4 w-4 text-ink-mute" aria-hidden />
              <span>{t("nav.logout")}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        // Sin link a /registro: el alta no es self-service. La ruta sigue
        // existiendo pero no se ofrece en la navegación.
        <Link to="/login" className="text-ink-soft underline hover:text-ink">
          {t("nav.login")}
        </Link>
      )}
    </div>
  );
}
