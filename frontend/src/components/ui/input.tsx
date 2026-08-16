import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

// `text-base md:text-sm` es intencional: 16px en mobile evita el zoom de iOS
// al focusear (ver también el override global en index.css). No bajar a text-sm.
const inputVariants = cva(
  "flex h-9 w-full bg-transparent text-base shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-ink-faint placeholder:italic focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
  {
    variants: {
      variant: {
        // Caja editorial: borde line, focus borde ink + ring accent.
        box: "rounded-md border border-input px-3 py-1 hover:border-ink-mute focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ring",
        // Línea: sin caja, solo borde inferior que se engrosa en focus.
        line: "rounded-none border-0 border-b border-input px-0 shadow-none hover:border-ink-mute focus-visible:border-b-2 focus-visible:border-ink",
      },
    },
    defaultVariants: { variant: "box" },
  },
);

function Input({
  className,
  type,
  variant,
  ref,
  ...props
}: React.ComponentProps<"input"> & VariantProps<typeof inputVariants>) {
  return (
    <input type={type} className={cn(inputVariants({ variant, className }))} ref={ref} {...props} />
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export { Input, inputVariants };
