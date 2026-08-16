import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN · TableToolbar
// ─────────────────────────────────────────────────────────────────────────────

interface SearchConfig {
  /** Controlado: el valor lo maneja el consumidor (que debounce para la query). */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

/**
 * Barra superior de tabla del admin v2: input de búsqueda (con icono + clear) y
 * un slot a la derecha para los controles de filtro (selects/pills) propios de
 * cada tabla. La búsqueda es controlada; el consumidor decide si debounce el
 * valor antes de pegarle al backend (`useDebouncedValue`).
 */
export function TableToolbar({
  search,
  children,
  meta,
  className,
}: {
  search?: SearchConfig;
  /** Controles de filtro a la derecha (los aporta cada tab). */
  children?: ReactNode;
  /** Texto/elemento al final (ej. "363 totales"). */
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 border-b border-line px-5 py-4",
        className,
      )}
    >
      {search ? <ToolbarSearch {...search} /> : null}
      {children}
      {meta != null ? (
        <span className="ml-auto font-mono text-xs tracking-wider text-ink-faint uppercase">
          {meta}
        </span>
      ) : null}
    </div>
  );
}

function ToolbarSearch({ value, onChange, placeholder }: SearchConfig) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-55 flex-1 items-center gap-2 rounded-sm border border-line bg-bg px-3 py-2">
      <Search className="size-4 shrink-0 text-ink-faint" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent font-serif text-sm text-ink outline-none placeholder:font-serif placeholder:text-ink-faint placeholder:italic"
      />
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onChange("")}
          className="size-6 shrink-0 text-ink-faint hover:bg-transparent hover:text-ink"
          aria-label={t("admin.toolbar.clearSearch")}
        >
          <X className="size-3.5" aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}
