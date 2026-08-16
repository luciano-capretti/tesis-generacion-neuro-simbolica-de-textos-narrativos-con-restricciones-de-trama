import { forwardRef, type ReactNode } from "react";
import { cn } from "../../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// STORY-BOOK · HardcoverFrame
// ─────────────────────────────────────────────────────────────────────────────

type HardcoverFrameProps = {
  top: ReactNode;
  middle: ReactNode;
  bottom: ReactNode;
  /**
   * Lado donde se dibuja el canto del lomo (pseudo `::after`). Para la
   * tapa (cover), el lomo va a la izquierda — adjacent al binding.
   * Para la contratapa (back cover), va a la derecha.
   */
  spineSide?: "left" | "right";
  className?: string;
};

/**
 * Marco tipográfico compartido por tapa y contratapa: gradient terracota
 * (clase `.storybook-cover`, definida en index.css), marco interior con
 * bevel, y tres bandas separadas por hairlines. Los contenidos de cada
 * banda se inyectan por prop.
 */
export const HardcoverFrame = forwardRef<HTMLDivElement, HardcoverFrameProps>(
  function HardcoverFrame({ top, middle, bottom, spineSide = "left", className }, ref) {
    return (
      <div
        ref={ref}
        // data-density="hard": react-pageflip la trata como tapa rígida —
        // anima el flip como una portada gruesa (sin pliegue ni bend),
        // que es lo natural para cover y contratapa. Sin esto, el lib
        // intenta doblarla como página suave y se ve "rota" durante el
        // gesto de flip.
        data-density="hard"
        data-spine={spineSide}
        className={cn(
          "storybook-cover relative h-full w-full overflow-hidden",
          "text-book-paper",
          className,
        )}
      >
        <div
          className={cn(
            "relative z-[1] mx-5.5 my-6 flex h-[calc(100%-48px)] flex-col",
            "gap-3 overflow-hidden rounded-sm",
            "border border-white/28",
            "px-4.5 pt-5 pb-4",
            "shadow-[inset_0_0_0_1px_oklch(0_0_0_/_0.08)]",
          )}
        >
          <div className="flex flex-col items-center gap-2 border-b border-white/22 pb-2.5">
            {top}
          </div>
          {middle}
          <div className="flex flex-col items-center gap-2 border-t border-white/22 pt-2.5">
            {bottom}
          </div>
        </div>
      </div>
    );
  },
);
