import type { ReactNode } from "react";
import { Card, CardContent } from "./ui/card";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · SideStats
// ─────────────────────────────────────────────────────────────────────────────

interface Stat {
  k: string;
  v: ReactNode;
  small?: string;
}

/**
 * Mini-grilla de 3 KPIs lateral a una eval / preview. Usa `ui/card`
 * para que el contenedor tenga el mismo border/radius que el resto
 * de las cards shadcn de la app.
 */
export function SideStats({ stats }: { stats: Stat[] }) {
  return (
    <div className="mt-5 grid grid-cols-3 gap-3">
      {stats.map((s) => (
        <Card key={s.k} className="rounded-md border-line bg-surface shadow-none">
          <CardContent className="p-4">
            <p className="mb-2 font-mono text-xxs tracking-wider text-ink-mute uppercase">
              {s.k}
            </p>
            <p className="font-serif text-2xl leading-none font-normal tracking-tight text-ink">
              {s.v}{" "}
              {s.small ? (
                <small className="font-sans text-sm font-normal text-ink-mute">{s.small}</small>
              ) : null}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
