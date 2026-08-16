import type { CSSProperties } from "react";
import { Skeleton as UISkeleton } from "./ui/skeleton";
import { cn } from "../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · Skeleton
// ─────────────────────────────────────────────────────────────────────────────

export type SkeletonProps = {
  className?: string;
  style?: CSSProperties;
  /** Ancho: número = px, string = cualquier unidad CSS. */
  width?: number | string;
  /** Alto: número = px, string = cualquier unidad CSS. */
  height?: number | string;
  /** Redondeado fuerte (pill). */
  pill?: boolean;
  /** Forma circular (avatar). */
  circle?: boolean;
  /** Rol ARIA; por defecto "presentation" para no ruido en lectores. */
  role?: string;
  /** Etiqueta accesible opcional para agrupadores. */
  "aria-label"?: string;
};

const toSize = (v: number | string | undefined): string | undefined =>
  v == null ? undefined : typeof v === "number" ? `${v}px` : v;

/**
 * Wrapper del `ui/skeleton` (shadcn) con API del design system
 * (width/height/pill/circle y semántica a11y).
 */
export function Skeleton({
  className,
  style,
  width,
  height,
  pill,
  circle,
  role = "presentation",
  "aria-label": ariaLabel,
}: SkeletonProps) {
  const finalStyle: CSSProperties = {
    ...style,
    width: toSize(width) ?? style?.width,
    height: toSize(height) ?? style?.height,
  };
  return (
    <UISkeleton
      role={role}
      aria-hidden={role === "presentation" ? true : undefined}
      aria-label={ariaLabel}
      className={cn(circle || pill ? "rounded-full" : "rounded-sm", className)}
      style={finalStyle}
    />
  );
}

export type SkeletonTextProps = {
  /** Cantidad de líneas. */
  lines?: number;
  /** Alto de cada línea. */
  lineHeight?: number | string;
  /** Gap vertical entre líneas. */
  gap?: number | string;
  /** Acortar la última línea (70% del ancho). */
  lastShort?: boolean;
  className?: string;
};

export function SkeletonText({
  lines = 3,
  lineHeight = 12,
  gap = 8,
  lastShort = true,
  className,
}: SkeletonTextProps) {
  const items = Array.from({ length: Math.max(1, lines) });
  return (
    <div
      className={cn("flex flex-col", className)}
      style={{ gap: toSize(gap) }}
      role="presentation"
      aria-hidden
    >
      {items.map((_, i) => (
        <Skeleton
          key={i}
          height={lineHeight}
          width={lastShort && i === items.length - 1 ? "70%" : "100%"}
        />
      ))}
    </div>
  );
}
