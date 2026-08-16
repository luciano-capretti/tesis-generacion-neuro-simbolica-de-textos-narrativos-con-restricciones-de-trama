import {
  Select as UISelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { cn } from "../lib/cn";
import { inputSkin } from "@/components/primitives";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · SelectDropdown
// ─────────────────────────────────────────────────────────────────────────────

export type SelectOption = {
  value: string;
  label: string;
  hint?: string;
};

export type SelectDropdownProps = {
  id?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  panelWidth?: string;
  className?: string;
};

/**
 * Sentinel interno para mapear el `value=""` que varios consumidores
 * usan como "default" (sin modelo / sin método) al formato que acepta
 * Radix Select, que prohíbe strings vacíos. Se desmapea en onChange.
 */
const EMPTY_SENTINEL = "__default__";
const toUi = (v: string): string => (v === "" ? EMPTY_SENTINEL : v);
const fromUi = (v: string): string => (v === EMPTY_SENTINEL ? "" : v);

/**
 * Select controlado sobre shadcn/ui (Radix Select). El trigger usa el
 * box-skin del DS (mismo `inputSkin` que Input/Textarea) y acepta `hint`
 * por opción mostrado como segunda línea en el item.
 */
export function SelectDropdown({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  placeholder,
  panelWidth,
  className,
}: SelectDropdownProps) {
  return (
    <UISelect value={toUi(value)} onValueChange={(next) => onChange(fromUi(next))}>
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          // Box-skin del DS (mismo skin que los Input/Textarea). El chevron
          // de shadcn queda visible; neutralizamos su focus ring (focus:) que
          // no lo pisa el focus-visible: del skin.
          inputSkin,
          "w-full max-w-full min-w-0 justify-between font-normal focus:ring-0",
          "[&>span]:block [&>span]:truncate",
          className,
        )}
      >
        <SelectValue placeholder={placeholder ?? ""} />
      </SelectTrigger>
      <SelectContent
        className="max-h-[60vh] border-line bg-surface shadow-popover"
        style={panelWidth ? { width: panelWidth } : undefined}
      >
        {options.map((o) => (
          <SelectItem
            key={o.value}
            value={toUi(o.value)}
            className={cn(
              "flex flex-col items-start gap-0.5 py-2.5 pr-8 pl-3 text-sm text-ink focus:bg-bg-sunk focus:text-ink",
            )}
          >
            <span className="flex w-full items-center justify-between gap-3">
              <span className={cn(o.value === value && "font-medium")}>{o.label}</span>
            </span>
            {o.hint ? (
              <span className="text-xs leading-snug text-ink-mute">{o.hint}</span>
            ) : null}
          </SelectItem>
        ))}
      </SelectContent>
    </UISelect>
  );
}
