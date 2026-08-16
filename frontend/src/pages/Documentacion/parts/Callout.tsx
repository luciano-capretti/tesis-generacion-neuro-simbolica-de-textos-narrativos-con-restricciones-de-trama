import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Eyebrow } from "@/components/primitives";

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · Callout
// ─────────────────────────────────────────────────────────────────────────────

export function Callout({ label, children }: { label: string; children: ReactNode }) {
  return (
    <aside
      className={cn(
        "relative mt-8 rounded-md border border-line bg-surface-raised",
        "text-ink-2 px-5 py-4 text-sm",
        "shadow-sm",
      )}
    >
      <span aria-hidden className="absolute top-4 bottom-4 left-0 w-[3px] rounded-full bg-accent" />
      <Eyebrow tracking="tight" className="m-0 mb-1 text-accent-ink">
        {label}
      </Eyebrow>
      <p className="m-0 font-serif leading-relaxed text-pretty">{children}</p>
    </aside>
  );
}
