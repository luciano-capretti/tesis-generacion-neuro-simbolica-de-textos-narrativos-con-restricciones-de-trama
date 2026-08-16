import type { ReactNode } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · FormDrawer
// ─────────────────────────────────────────────────────────────────────────────

interface FormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Chip "en vivo" junto al título. */
  liveLabel: string;
  /** Descripción accesible (sr-only). */
  descLabel: string;
  /** Si true, bloquea cerrar por Escape / click-outside (mientras se genera). */
  locked: boolean;
  /** Cuerpo del resumen del pedido. */
  children: ReactNode;
  /** Pie del drawer: progress mientras genera, o acciones volver/confirmar. */
  footer: ReactNode;
}

/**
 * Drawer lateral de revisión del pedido, compartido por /requerimiento y
 * /evaluadores. Migrado del `Sheet` inline de Requerimiento: header con título
 * Fraunces + chip live, cuerpo scrolleable y pie con slot. El cierre por
 * Escape/click-outside queda bloqueado mientras `locked` (no se pierde la
 * generación en curso ni la navegación diferida).
 */
export function FormDrawer({
  open,
  onOpenChange,
  title,
  liveLabel,
  descLabel,
  locked,
  children,
  footer,
}: FormDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-115 max-w-[92%] flex-col gap-0 p-0 sm:max-w-115"
        onEscapeKeyDown={(e) => locked && e.preventDefault()}
        onInteractOutside={(e) => locked && e.preventDefault()}
      >
        <div className="flex items-center gap-3 border-b-2 border-ink px-6 py-5 pr-14">
          <SheetTitle className="font-display text-xl font-normal text-ink">{title}</SheetTitle>
          <span className="flex items-center gap-1.5 font-mono text-xxs tracking-caps text-accent-ink uppercase before:h-1.5 before:w-1.5 before:rounded-full before:bg-accent before:content-['']">
            {liveLabel}
          </span>
          <SheetDescription className="sr-only">{descLabel}</SheetDescription>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>

        <div className="border-t border-line px-6 py-4">{footer}</div>
      </SheetContent>
    </Sheet>
  );
}
