import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { cn } from "../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · MonthPicker
// ─────────────────────────────────────────────────────────────────────────────

export type MonthPickerValue = { year: number; month: number } | null;

export type MonthPickerProps = {
  value: MonthPickerValue;
  onChange: (next: MonthPickerValue) => void;
  locale: string;
  /** Label para accesibilidad y trigger. */
  ariaLabel: string;
  placeholder: string;
  clearLabel: string;
  className?: string;
};

function parseYYYYMM(v: string | null | undefined): MonthPickerValue {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})$/.exec(v);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1 };
}

// PR 3 cleanup: mover toYYYYMM + monthPickerFromString a lib/dateDisplay.ts y dejar
// MonthPicker solo con el componente.
// eslint-disable-next-line react-refresh/only-export-components
export function toYYYYMM(v: MonthPickerValue): string | null {
  if (!v) return null;
  return `${v.year}-${String(v.month + 1).padStart(2, "0")}`;
}

// eslint-disable-next-line react-refresh/only-export-components
export function monthPickerFromString(v: string | null | undefined): MonthPickerValue {
  return parseYYYYMM(v);
}

/**
 * Selector de mes (sin día). Popover con navegación de año por flechas
 * y una grilla 3×4 de meses etiquetados con Intl.DateTimeFormat según
 * la locale activa. Devuelve `{year, month}` (month 0-11) o null.
 */
export function MonthPicker({
  value,
  onChange,
  locale,
  ariaLabel,
  placeholder,
  clearLabel,
  className,
}: MonthPickerProps) {
  const [open, setOpen] = useState(false);
  const today = useMemo(() => new Date(), []);
  const [cursorYear, setCursorYear] = useState<number>(() => value?.year ?? today.getFullYear());

  const monthNames = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { month: "short" });
    return Array.from({ length: 12 }, (_, i) => fmt.format(new Date(2020, i, 1)));
  }, [locale]);

  const triggerLabel = useMemo(() => {
    if (!value) return placeholder;
    const fmt = new Intl.DateTimeFormat(locale, {
      month: "long",
      year: "numeric",
    });
    return fmt.format(new Date(value.year, value.month, 1));
  }, [value, locale, placeholder]);

  const isSelected = (m: number) => !!value && value.year === cursorYear && value.month === m;
  const isCurrent = (m: number) => cursorYear === today.getFullYear() && m === today.getMonth();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          className={cn(
            "inline-flex h-9 items-center gap-2 rounded-full border border-line bg-bg-sunk px-3 text-sm text-ink shadow-none",
            "hover:border-ink-mute",
            "focus-visible:border-ink focus-visible:ring-[3px] focus-visible:ring-[oklch(0.58_0.12_40_/.18)] focus-visible:outline-none",
            "data-[state=open]:border-ink",
            className,
          )}
        >
          <CalendarIcon className="h-3.5 w-3.5 text-ink-mute" aria-hidden />
          <span className={cn("truncate", !value && "text-ink-mute")}>{triggerLabel}</span>
          {value ? (
            <span
              role="button"
              tabIndex={0}
              aria-label={clearLabel}
              className="-mr-1 ml-1 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-ink-mute hover:bg-line hover:text-ink"
              onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange(null);
                }
              }}
            >
              <X className="h-3 w-3" aria-hidden />
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-65 rounded-md border-line bg-surface p-3 text-ink shadow-popover"
      >
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            aria-label="Año anterior"
            onClick={() => setCursorYear((y) => y - 1)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-mute hover:bg-bg-sunk hover:text-ink"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <p className="m-0 font-display text-lg leading-none text-ink italic">{cursorYear}</p>
          <button
            type="button"
            aria-label="Año siguiente"
            onClick={() => setCursorYear((y) => y + 1)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-mute hover:bg-bg-sunk hover:text-ink"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {monthNames.map((label, m) => {
            const selected = isSelected(m);
            const current = isCurrent(m);
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  onChange({ year: cursorYear, month: m });
                  setOpen(false);
                }}
                className={cn(
                  "h-8 rounded-sm border text-xs capitalize transition-colors duration-150",
                  "focus-visible:ring-[3px] focus-visible:ring-[oklch(0.58_0.12_40_/.18)] focus-visible:outline-none",
                  selected
                    ? "border-ink bg-ink text-bg"
                    : current
                      ? "border-accent text-accent-ink hover:bg-bg-sunk"
                      : "text-ink-2 border-transparent hover:border-line hover:bg-bg-sunk",
                )}
              >
                {label.replace(".", "")}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
