import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes, Ref } from "react";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · Spinner
// ─────────────────────────────────────────────────────────────────────────────

const spinnerVariants = cva("inline-block animate-spin rounded-full border-line border-t-accent", {
  variants: {
    size: {
      sm: "h-4 w-4 border-2",
      md: "h-8 w-8 border-2",
      lg: "h-12 w-12 border-[3px]",
    },
  },
  defaultVariants: { size: "md" },
});

export interface SpinnerProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof spinnerVariants> {
  ref?: Ref<HTMLSpanElement>;
}

// Presentacional por diseño: el spinner se marca `aria-hidden` en los call-sites
// que ya tienen un texto de carga adyacente (RequireAuth/RequireAdmin/Acceso),
// para no duplicar el anuncio al screen reader. No fuerza `role`/`aria-label`.
export function Spinner({ className, size, ref, ...props }: SpinnerProps) {
  return <span ref={ref} className={cn(spinnerVariants({ size, className }))} {...props} />;
}

// Variants helper acompaña al componente (mismo patrón que Tag / ui-button).
// eslint-disable-next-line react-refresh/only-export-components
export { spinnerVariants };
