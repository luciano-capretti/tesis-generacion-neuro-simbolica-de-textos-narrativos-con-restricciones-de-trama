import type { MyGenerationItem } from "@/types/api";
import { BookSpine } from "./BookSpine";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "../ui/carousel";
import { cn } from "../../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// LIBRARY · Shelf
// ─────────────────────────────────────────────────────────────────────────────

export type ShelfProps = {
  items: MyGenerationItem[];
  /**
   * Total de generaciones visibles según filtros actuales — se usa
   * para calcular el serial "REQ-XXX" de cada lomo de modo que el más
   * reciente tenga el número más alto dentro del set mostrado.
   */
  total: number;
  className?: string;
};

/**
 * Estante único horizontal: todos los cuentos como lomos en una sola
 * fila, navegables con drag libre (embla) y flechas ‹ › a los costados.
 * Debajo va la baseline gruesa de ink que simula el peso del mueble.
 */
export function Shelf({ items, total, className }: ShelfProps) {
  return (
    <div className={cn("relative", className)}>
      <Carousel
        opts={{ align: "start", dragFree: true, containScroll: "trimSnaps" }}
        className="px-12"
      >
        <CarouselContent className="shelf__row min-h-96 items-end">
          {items.map((it, i) => (
            <CarouselItem key={it.id} className="basis-auto">
              <BookSpine
                item={it}
                serial={`REQ-${String(Math.max(1, total - i)).padStart(3, "0")}`}
              />
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious
          aria-label="Anterior"
          className="left-0 border-line bg-surface text-ink shadow-md hover:bg-bg-sunk hover:text-ink"
        />
        <CarouselNext
          aria-label="Siguiente"
          className="right-0 border-line bg-surface text-ink shadow-md hover:bg-bg-sunk hover:text-ink"
        />
      </Carousel>
      {/* Tablón de madera: paleta fija (decorativa) válida en light y dark —
          el highlight superior + la sombra inferior le dan volumen de estante. */}
      <div
        aria-hidden
        className="mx-12 h-3.5 rounded-xs shadow-[inset_0_2px_0_oklch(0.6_0.05_60_/_0.5),0_12px_22px_-8px_oklch(0.18_0.02_50_/_0.55),0_4px_8px_oklch(0.15_0.02_50_/_0.3)]"
        style={{
          background: "linear-gradient(180deg, oklch(0.44 0.045 52) 0%, oklch(0.31 0.035 50) 100%)",
        }}
      />
    </div>
  );
}
