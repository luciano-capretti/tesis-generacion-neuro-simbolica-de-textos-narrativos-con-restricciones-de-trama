import * as React from "react";
import * as TogglePrimitive from "@radix-ui/react-toggle";

import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// UI · Chip (componente editorial sobre Radix Toggle)
// ─────────────────────────────────────────────────────────────────────────────

// Chip interactivo (ej. AOIs): pill toggle construido sobre Radix Toggle para
// reusar estado/a11y (`aria-pressed`, teclado). Estático/badge → usar `Tag`.
// on → fondo ink, texto bg (paper). Ver 06-Componentes.html del handoff.
const chipClass =
  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm text-ink-soft transition-colors hover:border-ink-mute hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=on]:border-ink data-[state=on]:bg-ink data-[state=on]:text-bg";

function Chip({
  className,
  ref,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root>) {
  return <TogglePrimitive.Root ref={ref} className={cn(chipClass, className)} {...props} />;
}

// Código mono opcional dentro del chip (ej. "aoi-01"). Piso a11y 12px (text-xxs).
function ChipCode({ className, ref, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      ref={ref}
      className={cn("font-mono text-xxs opacity-60", className)}
      {...props}
    />
  );
}

export { Chip, ChipCode };
