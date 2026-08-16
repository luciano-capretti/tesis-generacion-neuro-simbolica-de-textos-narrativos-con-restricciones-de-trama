import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Command as CommandPrimitive } from "cmdk";
import {
  BookOpen,
  FileText,
  Home as HomeIcon,
  Library,
  Moon,
  PenLine,
  Ruler,
  Search,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { Dialog, DialogPortal, DialogOverlay } from "./ui/dialog";
import {
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "./ui/command";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useCommandPalette } from "../context/CommandPaletteContext";
import { useTransitionNavigate } from "@/hooks/useTransitionNavigate";
import { getMyGenerations } from "@/api/queries/stories";
import type { MyGenerationItem } from "@/types/api";
import { titleFromStory } from "../lib/storyDisplay";
import { cn } from "../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · CommandPalette
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Paleta de comandos global (⌘K / Ctrl+K). Combina navegación, búsqueda
 * fuzzy entre los cuentos del usuario y acciones rápidas.
 *
 * Skin editorial propio — no usa `CommandDialog` de shadcn porque el
 * default tiene padding + border-radius + estilos de Dialog que no
 * encajaban. Compongo primitivas de Radix Dialog + cmdk directo.
 */
export function CommandPalette() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { theme, toggle, darkModeEnabled } = useTheme();
  const navigate = useTransitionNavigate();
  const { open, setOpen } = useCommandPalette();
  const [stories, setStories] = useState<MyGenerationItem[]>([]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setOpen]);

  useEffect(() => {
    if (!open || !user || stories.length > 0) return;
    let cancelled = false;
    getMyGenerations({ limit: 100 })
      .then((page) => {
        if (!cancelled) setStories(page.items);
      })
      .catch(() => {
        /* sin bloqueo: el menu sigue usable para nav */
      });
    return () => {
      cancelled = true;
    };
  }, [open, user, stories.length]);

  function go(path: string) {
    setOpen(false);
    navigate(path);
  }

  function onToggleTheme() {
    setOpen(false);
    toggle();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPortal>
        <DialogOverlay className="cmdk-overlay" />
        {/* Wrapper flex a inset-0 que centra el panel vertical+horizontal.
            Mucho más estable que translate -50% ante contenido cambiante. */}
        <div className="cmdk-wrap">
          <DialogPrimitive.Content
            aria-label={t("cmdk.placeholder")}
            className={cn(
              "cmdk-panel pointer-events-auto relative",
              "w-full max-w-160",
              "overflow-hidden rounded-lg",
              "border border-line bg-surface-raised",
              "shadow-overlay",
              "data-[state=closed]:animate-out data-[state=open]:animate-in",
              "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
              "data-[state=closed]:zoom-out-[0.96] data-[state=open]:zoom-in-[0.98]",
              "data-[state=closed]:slide-out-to-top-[2%] data-[state=open]:slide-in-from-top-[2%]",
            )}
          >
            {/* título accesible (SR-only) */}
            <DialogPrimitive.Title className="sr-only">
              {t("cmdk.placeholder")}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              {t("cmdk.empty")}
            </DialogPrimitive.Description>

            <CommandPrimitive className="cmdk-root flex h-full w-full flex-col bg-transparent text-ink">
              {/* Input row: la fila entera tiene focus-within styles para que
                el foco se vea como un "halo" accent sutil arriba/abajo del
                input, sin ring feo alrededor del <input>. */}
              <div
                cmdk-input-wrapper=""
                className="cmdk-input-wrap relative flex items-center gap-3 px-5 py-4"
              >
                <Search
                  className="size-4.5 shrink-0 text-ink-mute transition-colors"
                  aria-hidden
                />
                <CommandPrimitive.Input
                  placeholder={t("cmdk.placeholder")}
                  className={cn(
                    "flex w-full bg-transparent font-serif text-base leading-6",
                    "text-ink placeholder:text-ink-mute placeholder:italic",
                    "border-0 outline-none",
                  )}
                />
                <kbd className="hidden shrink-0 items-center gap-1 rounded-sm border border-line bg-bg-sunk px-2 py-1 font-mono text-xs tracking-wide text-ink-mute sm:inline-flex">
                  <span className="text-xs">ESC</span>
                </kbd>
              </div>

              <CommandList className="max-h-[min(70vh,520px)] overflow-x-hidden overflow-y-auto p-2">
                <CommandEmpty className="py-10 text-center font-serif text-ink-mute italic">
                  {t("cmdk.empty")}
                </CommandEmpty>

                <CommandGroup
                  heading={t("cmdk.nav")}
                  className={cn(
                    "p-1 text-ink",
                    "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1",
                    "[&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-xxs",
                    "[&_[cmdk-group-heading]]:tracking-eyebrow [&_[cmdk-group-heading]]:uppercase",
                    "[&_[cmdk-group-heading]]:text-ink-mute",
                  )}
                >
                  <PaletteItem
                    icon={<HomeIcon />}
                    onSelect={() => go("/dashboard")}
                    label={t("cmdk.go.home")}
                  />
                  <PaletteItem
                    icon={<PenLine />}
                    onSelect={() => go("/requerimiento")}
                    label={t("cmdk.go.requerimiento")}
                  />
                  <PaletteItem
                    icon={<Ruler />}
                    onSelect={() => go("/evaluadores")}
                    label={t("cmdk.go.evaluadores")}
                  />
                  <PaletteItem
                    icon={<FileText />}
                    onSelect={() => go("/evaluacion")}
                    label={t("cmdk.go.evaluacion")}
                  />
                  <PaletteItem
                    icon={<Library />}
                    onSelect={() => go("/mis-generaciones")}
                    label={t("cmdk.go.mygen")}
                  />
                  <PaletteItem
                    icon={<BookOpen />}
                    onSelect={() => go("/documentacion")}
                    label={t("cmdk.go.docs")}
                  />
                  {user?.is_admin ? (
                    <PaletteItem
                      icon={<ShieldCheck />}
                      onSelect={() => go("/admin")}
                      label={t("cmdk.go.admin")}
                    />
                  ) : null}
                </CommandGroup>

                {stories.length > 0 ? (
                  <>
                    <CommandSeparator className="-mx-1 my-2 h-px bg-line-soft" />
                    <CommandGroup
                      heading={t("cmdk.stories")}
                      className={cn(
                        "p-1 text-ink",
                        "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1",
                        "[&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-xxs",
                        "[&_[cmdk-group-heading]]:tracking-eyebrow [&_[cmdk-group-heading]]:uppercase",
                        "[&_[cmdk-group-heading]]:text-ink-mute",
                      )}
                    >
                      {stories.map((s) => {
                        const title = titleFromStory(s.preview, s.run_id);
                        return (
                          <PaletteItem
                            key={s.id}
                            value={`${title} ${s.run_id} ${s.mode_id ?? ""}`}
                            onSelect={() => go(`/mis-generaciones/${s.id}?v=book`)}
                            icon={<Search />}
                            label={title}
                            shortcut={s.mode_id ?? undefined}
                            italic
                          />
                        );
                      })}
                    </CommandGroup>
                  </>
                ) : null}

                {darkModeEnabled ? (
                  <>
                    <CommandSeparator className="-mx-1 my-2 h-px bg-line-soft" />
                    <CommandGroup
                      heading={t("cmdk.actions")}
                      className={cn(
                        "p-1 text-ink",
                        "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1",
                        "[&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-xxs",
                        "[&_[cmdk-group-heading]]:tracking-eyebrow [&_[cmdk-group-heading]]:uppercase",
                        "[&_[cmdk-group-heading]]:text-ink-mute",
                      )}
                    >
                      <PaletteItem
                        icon={theme === "dark" ? <Sun /> : <Moon />}
                        onSelect={onToggleTheme}
                        label={theme === "dark" ? t("cmdk.themeLight") : t("cmdk.themeDark")}
                      />
                    </CommandGroup>
                  </>
                ) : null}
              </CommandList>
            </CommandPrimitive>
          </DialogPrimitive.Content>
        </div>
      </DialogPortal>
    </Dialog>
  );
}

type PaletteItemProps = {
  label: string;
  icon: React.ReactNode;
  onSelect: () => void;
  value?: string;
  shortcut?: string;
  italic?: boolean;
};

function PaletteItem({ label, icon, onSelect, value, shortcut, italic }: PaletteItemProps) {
  return (
    <CommandItem
      value={value}
      onSelect={onSelect}
      className={cn(
        "group relative my-px flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2",
        "text-ink-2 text-sm outline-none",
        "transition-colors duration-100",
        "data-[selected=true]:bg-accent-soft data-[selected=true]:text-ink",
        "[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-mute",
        "data-[selected=true]:[&_svg]:text-accent-ink",
      )}
    >
      {icon}
      <span className={cn("flex-1 truncate", italic && "font-serif text-base italic")}>
        {label}
      </span>
      {shortcut ? (
        <CommandShortcut className="ml-auto font-mono text-xxs tracking-caps text-ink-mute uppercase">
          {shortcut}
        </CommandShortcut>
      ) : null}
    </CommandItem>
  );
}
