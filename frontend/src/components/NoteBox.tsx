import type { ReactNode } from "react";
import { Alert, AlertDescription } from "./ui/alert";
import { cn } from "../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · NoteBox
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Callout del DS basado en shadcn/ui Alert. Conserva el look de barra
 * lateral accent + bg-accent-soft del diseño original.
 */
export function NoteBox({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Alert
      className={cn(
        "mb-5 rounded-sm rounded-l-none border-0 border-l-[3px] border-l-accent bg-accent-soft px-4 py-3 text-sm text-ink",
        className,
      )}
    >
      <AlertDescription className="text-sm text-ink [&_p]:leading-relaxed">
        {children}
      </AlertDescription>
    </Alert>
  );
}
