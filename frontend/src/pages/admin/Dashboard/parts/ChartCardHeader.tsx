import type { ReactNode } from "react";

import { CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · ChartCardHeader
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Header compartido de las cards de métricas del panel: eyebrow (mono/uppercase)
 * + título (display). `children` es el slot opcional para una nota/resumen
 * debajo del título. `bordered` agrega el separador inferior (cards con gráfico
 * + tabla). Centraliza el estilado que antes se copiaba en cada chart.
 */
export function ChartCardHeader({
  eyebrow,
  title,
  bordered = false,
  children,
}: {
  eyebrow: string;
  title: string;
  bordered?: boolean;
  children?: ReactNode;
}) {
  return (
    <CardHeader className={cn(bordered && "border-b border-line-soft")}>
      <CardDescription className="font-mono text-xs tracking-eyebrow text-ink-mute uppercase">
        {eyebrow}
      </CardDescription>
      <CardTitle
        className="mt-1 font-display text-2xl font-normal text-ink"
        style={{ letterSpacing: "-0.01em" }}
      >
        {title}
      </CardTitle>
      {children}
    </CardHeader>
  );
}
