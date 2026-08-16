import type { HTMLAttributes, Ref } from "react";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · SectionHeader
// ─────────────────────────────────────────────────────────────────────────────

interface RootProps extends HTMLAttributes<HTMLElement> {
  ref?: Ref<HTMLElement>;
}

export function SectionHeaderRoot({ className, children, ref, ...props }: RootProps) {
  return (
    <header
      ref={ref}
      className={cn("mb-6 flex items-end justify-between gap-4", className)}
      {...props}
    >
      {children}
    </header>
  );
}

interface TitleProps extends HTMLAttributes<HTMLHeadingElement> {
  ref?: Ref<HTMLHeadingElement>;
}

export function SectionHeaderTitle({ className, ref, ...props }: TitleProps) {
  return (
    <h2
      ref={ref}
      className={cn("font-display text-2xl text-ink", className)}
      {...props}
    />
  );
}

interface DescriptionProps extends HTMLAttributes<HTMLParagraphElement> {
  ref?: Ref<HTMLParagraphElement>;
}

export function SectionHeaderDescription({ className, ref, ...props }: DescriptionProps) {
  return (
    <p
      ref={ref}
      className={cn("mt-1 text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

interface ActionsProps extends HTMLAttributes<HTMLDivElement> {
  ref?: Ref<HTMLDivElement>;
}

export function SectionHeaderActions({ className, ref, ...props }: ActionsProps) {
  return (
    <div
      ref={ref}
      className={cn("flex shrink-0 items-center gap-2", className)}
      {...props}
    />
  );
}
