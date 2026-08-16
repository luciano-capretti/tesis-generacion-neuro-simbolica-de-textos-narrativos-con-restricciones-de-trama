import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const cardVariants = cva("", {
  variants: {
    elevation: {
      // Default histórico del primitivo (sin cambios visuales).
      flat: "rounded-xl border bg-card text-card-foreground shadow",
      // Panel flotante: borde line + sombra alta. Sin `text-card-foreground`
      // a propósito (los usos originales no lo tenían; preserva su color heredado).
      floating: "rounded-lg border border-line bg-card shadow-[0_12px_40px_oklch(0.2_0.02_75_/_0.18)]",
    },
  },
  defaultVariants: { elevation: "flat" },
});

function Card({
  className,
  elevation,
  ref,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof cardVariants>) {
  return <div ref={ref} className={cn(cardVariants({ elevation }), className)} {...props} />;
}

function CardHeader({ className, ref, ...props }: React.ComponentProps<"div">) {
  return (
    <div ref={ref} className={cn("flex flex-col space-y-1.5 p-6", className)} {...props} />
  );
}

function CardTitle({ className, ref, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      ref={ref}
      className={cn("leading-none font-semibold tracking-tight", className)}
      {...props}
    />
  );
}

function CardDescription({ className, ref, ...props }: React.ComponentProps<"div">) {
  return <div ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />;
}

function CardContent({ className, ref, ...props }: React.ComponentProps<"div">) {
  return <div ref={ref} className={cn("p-6 pt-0", className)} {...props} />;
}

function CardFooter({ className, ref, ...props }: React.ComponentProps<"div">) {
  return <div ref={ref} className={cn("flex items-center p-6 pt-0", className)} {...props} />;
}

// eslint-disable-next-line react-refresh/only-export-components
export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent, cardVariants };
