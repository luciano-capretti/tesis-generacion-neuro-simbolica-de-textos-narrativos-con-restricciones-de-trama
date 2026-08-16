import { cn } from "@/lib/utils";

/**
 * Skeleton base. Usa la clase `.skeleton` del design system (shimmer
 * con gradiente y soporte de `prefers-reduced-motion`) en lugar de
 * `animate-pulse` para que encaje con la paleta oklch de la app.
 */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("skeleton block rounded-md", className)} {...props} />;
}

export { Skeleton };
