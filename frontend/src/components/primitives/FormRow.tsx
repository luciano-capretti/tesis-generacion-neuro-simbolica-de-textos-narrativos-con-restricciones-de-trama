import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes, Ref } from "react";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · FormRow
// ─────────────────────────────────────────────────────────────────────────────

const formRowVariants = cva("grid gap-4", {
  variants: {
    cols: {
      1: "grid-cols-1",
      2: "grid-cols-1 md:grid-cols-2",
      3: "grid-cols-1 md:grid-cols-3",
    },
  },
  defaultVariants: { cols: 2 },
});

export interface FormRowProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof formRowVariants> {
  ref?: Ref<HTMLDivElement>;
}

export function FormRow({ className, cols, ref, ...props }: FormRowProps) {
  return <div ref={ref} className={cn(formRowVariants({ cols, className }))} {...props} />;
}

// Variants helper acompaña al componente (mismo patrón que shadcn ui/*).
// eslint-disable-next-line react-refresh/only-export-components
export { formRowVariants };
