import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// UI · Button (customización editorial sobre shadcn)
// ─────────────────────────────────────────────────────────────────────────────

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline: "border border-input bg-background shadow-sm hover:bg-muted hover:text-foreground",
        secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
        ghost: "hover:bg-muted hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        // ── Variantes editoriales del evaluador público ──────────────────────
        // Solo "look" (color/tipografía/sombra/hover); la geometría
        // (padding, alto, ancho, gap) va por className en cada uso. font-normal
        // resetea el font-medium de la base: los <button> nativos no lo tenían.
        // focus-visible:ring-2 conserva el grosor del outline 2px que los nativos
        // heredaban del :where(button,a):focus-visible global (a11y, WCAG 2.4.7).
        // CTA terracota con anillos inset (letterpress). Look canónico del CTA
        // "Generar"; SubmitBar lo reusa y pisa drop-shadow/padding por className.
        letterpress:
          "rounded-[3px] bg-accent font-mono font-normal uppercase tracking-[0.26em] text-[var(--paper)] shadow-[inset_0_0_0_1px_oklch(1_0_0/0.34),inset_0_0_0_4px_var(--accent),inset_0_0_0_5px_oklch(1_0_0/0.55),0_10px_24px_oklch(0_0_0/0.18)] transition-all hover:bg-[color-mix(in_oklch,var(--accent)_92%,black_8%)] focus-visible:ring-2",
        // Accent sólido SIN anillos (ThankYou "otra vez", "enviar" del diálogo).
        accent:
          "rounded-[3px] bg-accent font-mono font-normal uppercase tracking-[0.26em] text-[var(--paper)] transition-all hover:bg-[color-mix(in_oklch,var(--accent)_92%,black_8%)] focus-visible:ring-2",
        // Ghost editorial: borde line, transparente, mono uppercase.
        "editorial-ghost":
          "rounded-[3px] border border-line bg-transparent font-mono font-normal uppercase tracking-[0.22em] text-ink-mute hover:bg-bg-sunk hover:text-ink focus-visible:ring-2",
        // Flechas ‹/› del PresetPager. opacity-30 propio en disabled.
        pager:
          "bg-transparent font-display font-normal text-[22px] leading-none text-accent italic transition-colors hover:text-ink focus-visible:ring-2 disabled:opacity-30",
        // FAB redondo del HelpFab (posición/tamaño van por className en el uso).
        fab: "rounded-full bg-accent font-semibold text-[var(--paper)] shadow-lg hover:opacity-90 focus-visible:ring-2",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
      // `round` se define después de `size` para que su `rounded-full` gane
      // sobre el `rounded-md` de la base (twMerge, last-wins). Para icon-buttons
      // redondos (favorito, pin, etc.).
      shape: {
        default: "",
        round: "rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
      shape: "default",
    },
  },
);

export interface ButtonProps
  extends React.ComponentProps<"button">, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

function Button({ className, variant, size, shape, asChild = false, ref, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, shape, className }))}
      ref={ref}
      {...props}
    />
  );
}

// PR 3 cleanup: shadcn primitive — disable permanente (ver badge.tsx).
// eslint-disable-next-line react-refresh/only-export-components
export { Button, buttonVariants };
