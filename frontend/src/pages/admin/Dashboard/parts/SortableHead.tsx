import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import type { SortDir } from "@/api/queries/admin";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · SortableHead
// ─────────────────────────────────────────────────────────────────────────────

export function SortableHead<T extends string>({
  field,
  current,
  dir,
  onChange,
  className,
  align = "left",
  children,
}: {
  field: T;
  current: T;
  dir: SortDir;
  onChange: (field: T) => void;
  className?: string;
  align?: "left" | "right";
  children: ReactNode;
}) {
  const active = current === field;
  const Icon = active ? (dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <TableHead className={cn("p-0", className)}>
      <button
        type="button"
        onClick={() => onChange(field)}
        className={cn(
          "flex w-full items-center gap-1.5 bg-transparent px-3 py-2 font-mono text-xs tracking-wider uppercase transition-colors",
          active ? "text-ink" : "text-ink-mute hover:text-ink-soft",
          align === "right" && "justify-end",
        )}
        aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      >
        {align === "left" && <span>{children}</span>}
        <Icon
          className={cn("size-3 flex-shrink-0", active ? "text-accent-ink" : "text-ink-faint")}
          aria-hidden
        />
        {align === "right" && <span>{children}</span>}
      </button>
    </TableHead>
  );
}
