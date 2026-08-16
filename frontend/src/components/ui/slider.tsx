import * as React from "react";

import { cn } from "@/lib/cn";

export type SliderProps = Omit<React.ComponentPropsWithoutRef<"input">, "type">;

/**
 * Slider sobre `<input type="range">` nativo: accesible (teclado + ARIA) sin
 * dependencias extra. El thumb/track toman el color del tema vía `accent-color`.
 */
export const Slider = React.forwardRef<HTMLInputElement, SliderProps>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      type="range"
      className={cn(
        "h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--paper-2)]",
        "accent-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none",
        className,
      )}
      {...props}
    />
  ),
);
Slider.displayName = "Slider";
