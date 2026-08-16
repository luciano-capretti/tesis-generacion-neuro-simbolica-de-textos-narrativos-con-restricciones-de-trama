import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// UI · Alert (customización editorial sobre shadcn)
// ─────────────────────────────────────────────────────────────────────────────

const alertVariants = cva(
  "relative w-full rounded-lg border px-4 py-3 text-sm [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 [&>svg]:text-ink [&>svg~*]:pl-7",
  {
    variants: {
      variant: {
        default: "border-line bg-surface text-ink",
        danger: "border-danger/30 bg-danger/10 text-danger [&>svg]:text-danger",
        success: "border-success/30 bg-success/10 text-success [&>svg]:text-success",
        // Alertas inline editoriales (handoff): borde-izquierdo 4px (escala) del
        // color semántico + fondo tenue. info=accent terracota, warning=ocre.
        info: "border-accent-soft border-l-4 border-l-accent bg-accent-fog text-ink [&>svg]:text-accent-ink",
        warning:
          "border-warning/40 border-l-4 border-l-warning bg-warning/10 text-ink [&>svg]:text-warning",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Alert({
  className,
  variant,
  ref,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div ref={ref} role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
  );
}

function AlertTitle({ className, ref, ...props }: React.ComponentProps<"h5">) {
  return (
    <h5
      ref={ref}
      className={cn("mb-1 leading-none font-medium tracking-tight", className)}
      {...props}
    />
  );
}

function AlertDescription({ className, ref, ...props }: React.ComponentProps<"div">) {
  return <div ref={ref} className={cn("text-sm [&_p]:leading-relaxed", className)} {...props} />;
}

export { Alert, AlertTitle, AlertDescription };
