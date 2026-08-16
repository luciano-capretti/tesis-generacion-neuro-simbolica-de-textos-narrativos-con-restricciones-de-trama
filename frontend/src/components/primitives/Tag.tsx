import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes, Ref } from "react";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · Tag
// ─────────────────────────────────────────────────────────────────────────────

const tagVariants = cva("inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium", {
  variants: {
    tone: {
      info: "bg-accent-fog text-accent-ink",
      success: "bg-success/10 text-success",
      warning: "bg-mark text-ink",
      danger: "bg-danger/10 text-danger",
      neutral: "bg-muted text-muted-foreground",
      // Sólido oscuro (ej. badge de rol admin). Reemplaza al Badge shadcn.
      solid: "bg-ink text-bg",
    },
    shape: {
      default: "rounded-md",
      pill: "rounded-full",
    },
  },
  defaultVariants: { tone: "neutral", shape: "default" },
});

export interface TagProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof tagVariants> {
  ref?: Ref<HTMLSpanElement>;
}

export function Tag({ className, tone, shape, ref, ...props }: TagProps) {
  return <span ref={ref} className={cn(tagVariants({ tone, shape, className }))} {...props} />;
}

// Variants helper acompaña al componente (mismo patrón que shadcn ui/badge,
// ui/button, ui/toggle). El disable es permanente: el cost de splitear el
// archivo no compensa.
// eslint-disable-next-line react-refresh/only-export-components
export { tagVariants };
