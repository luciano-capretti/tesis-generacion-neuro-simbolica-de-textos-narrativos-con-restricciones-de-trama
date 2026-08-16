import { memo } from "react";
import { cn } from "../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · AppMark
// ─────────────────────────────────────────────────────────────────────────────

export type AppMarkProps = {
  size?: number;
  className?: string;
  /** Desactiva animaciones (también se respeta `prefers-reduced-motion` por CSS). */
  static?: boolean;
  title?: string;
};

// Árbol SVG estático: izado a nivel de módulo para que React no lo reconcilie
// en cada render (rendering-hoist-jsx).
const MARK_SVG = (
  <svg
    viewBox="0 0 24 24"
    width="100%"
    height="100%"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* línea base con flourish final */}
    <path className="app-mark__line" d="M3 21h8.2c.7 0 1.1-.4 1.1-1" />

    {/* pluma — se balancea sobre su punta */}
    <g className="app-mark__quill">
      <path d="M5 19c6-1 11-6 14-14-6 1-11 6-14 14z" />
      <path d="M5 19l3-3" />
    </g>

    {/* punto de tinta en acento cálido — se posa al final del flourish */}
    <circle
      className="app-mark__ink"
      cx="12.3"
      cy="20"
      r="1.05"
      fill="var(--accent)"
      stroke="none"
    />
  </svg>
);

/**
 * Marca del taller: una pluma de escribir con trazo de escritura debajo.
 * Toma el mismo lenguaje gráfico que `EmptyIconQuill` (line-art, currentColor)
 * y lo escala a logo con micro-animaciones de balanceo y trazo.
 */
function AppMarkInner({ size = 32, className, static: isStatic, title }: AppMarkProps) {
  return (
    <span
      className={cn("app-mark", isStatic && "app-mark--static", className)}
      style={{ width: size, height: size }}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {MARK_SVG}
    </span>
  );
}

export const AppMark = memo(AppMarkInner);
