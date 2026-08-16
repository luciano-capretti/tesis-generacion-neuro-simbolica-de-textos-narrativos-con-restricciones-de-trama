import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes, Ref } from "react";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · Eyebrow
// ─────────────────────────────────────────────────────────────────────────────

// `text-xxs` (12px) es el piso de accesibilidad para captions/eyebrows; no se
// baja de ahí. Por eso no hay variante de tamaño (un eyebrow más chico violaría
// el piso). El único eje que varía es el tracking.
const eyebrowVariants = cva("font-mono text-xxs uppercase", {
  variants: {
    tracking: {
      tight: "tracking-caps",
      wide: "tracking-eyebrow",
    },
  },
  defaultVariants: { tracking: "wide" },
});

const DEFAULT_RULE = "h-px w-8 bg-accent";

export interface EyebrowProps
  extends HTMLAttributes<HTMLParagraphElement>, VariantProps<typeof eyebrowVariants> {
  /**
   * Hairline a la izquierda del texto. `true` usa el default (`h-px w-8 bg-accent`);
   * un string permite ajustar ancho/color (ej. `"h-px w-6 bg-white/60"`). Al activarse,
   * el wrapper pasa a `inline-flex items-center gap-3`. El color/margen/display del texto
   * van por `className` (varían por superficie).
   */
  rule?: boolean | string;
  ref?: Ref<HTMLParagraphElement>;
}

export function Eyebrow({
  className,
  tracking,
  rule,
  children,
  ref,
  ...props
}: EyebrowProps) {
  const ruleCls = rule === true ? DEFAULT_RULE : rule;
  return (
    <p
      ref={ref}
      className={cn(
        eyebrowVariants({ tracking }),
        rule && "inline-flex items-center gap-3",
        className,
      )}
      {...props}
    >
      {ruleCls ? <span aria-hidden className={cn("block flex-shrink-0", ruleCls)} /> : null}
      {children}
    </p>
  );
}

// Variants helper acompaña al componente (mismo patrón que Tag / Spinner).
// eslint-disable-next-line react-refresh/only-export-components
export { eyebrowVariants };
