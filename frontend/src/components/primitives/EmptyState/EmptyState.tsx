import type { HTMLAttributes, ReactNode, Ref } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · EmptyState
// ─────────────────────────────────────────────────────────────────────────────

interface EmptyStateRootProps extends HTMLAttributes<HTMLDivElement> {
  ref?: Ref<HTMLDivElement>;
}

export function EmptyStateRoot({ className, children, ref, ...props }: EmptyStateRootProps) {
  return (
    <Card
      ref={ref}
      className={cn("mx-auto rounded-md border-line bg-surface shadow-none", className)}
      {...props}
    >
      <CardContent className="px-6 py-12 sm:px-10 sm:py-16">
        <div
          role="status"
          className="mx-auto flex max-w-lg flex-col items-center gap-4 text-center"
        >
          {children}
        </div>
      </CardContent>
    </Card>
  );
}

// Variante sin Card wrapper, para encajar dentro de otro contenedor.
export function EmptyStateRootPlain({ className, children, ref, ...props }: EmptyStateRootProps) {
  return (
    <div ref={ref} className={cn("px-4 py-12", className)} {...props}>
      <div role="status" className="mx-auto flex max-w-lg flex-col items-center gap-4 text-center">
        {children}
      </div>
    </div>
  );
}

// Variante compacta para "sin datos" inline en tablas/charts del admin: un
// one-liner denso (mono) con role="status" para que el SR lo anuncie. No usa
// Card ni el layout en columna del Root — es sólo el mensaje.
export function EmptyStateInline({
  className,
  ref,
  ...props
}: HTMLAttributes<HTMLParagraphElement> & { ref?: Ref<HTMLParagraphElement> }) {
  return (
    <p
      ref={ref}
      role="status"
      className={cn("py-8 text-center font-mono text-xs text-ink-mute", className)}
      {...props}
    />
  );
}

interface EmptyStateIconProps {
  children: ReactNode;
  className?: string;
}

export function EmptyStateIcon({ children, className }: EmptyStateIconProps) {
  return (
    <div
      aria-hidden
      className={cn(
        "flex h-14 w-14 items-center justify-center rounded-full border border-line bg-bg-sunk text-ink-mute",
        className,
      )}
    >
      {children}
    </div>
  );
}

interface EmptyStateTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  ref?: Ref<HTMLHeadingElement>;
}

export function EmptyStateTitle({ className, ref, ...props }: EmptyStateTitleProps) {
  return (
    <h2
      ref={ref}
      className={cn("font-display text-xl leading-snug font-normal text-ink", className)}
      {...props}
    />
  );
}

interface EmptyStateDescriptionProps extends HTMLAttributes<HTMLParagraphElement> {
  ref?: Ref<HTMLParagraphElement>;
}

export function EmptyStateDescription({ className, ref, ...props }: EmptyStateDescriptionProps) {
  return (
    <p
      ref={ref}
      className={cn("text-sm leading-relaxed text-ink-soft", className)}
      {...props}
    />
  );
}

interface EmptyStateActionsProps extends HTMLAttributes<HTMLDivElement> {
  ref?: Ref<HTMLDivElement>;
}

export function EmptyStateActions({ className, ref, ...props }: EmptyStateActionsProps) {
  return (
    <div
      ref={ref}
      className={cn("mt-1 flex flex-wrap justify-center gap-3", className)}
      {...props}
    />
  );
}
