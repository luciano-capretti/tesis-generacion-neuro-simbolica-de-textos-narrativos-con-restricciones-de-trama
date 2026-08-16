import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ToggleGroup, ToggleGroupItem } from "./ui/toggle-group";
import { cn } from "../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · SegmentedToggle
// ─────────────────────────────────────────────────────────────────────────────

export type SegmentedOption<V extends string> = {
  value: V;
  label: ReactNode;
};

export type SegmentedToggleProps<V extends string> = {
  value: V;
  onChange: (next: V) => void;
  options: [SegmentedOption<V>, SegmentedOption<V>, ...SegmentedOption<V>[]];
  /** Etiqueta accesible del grupo. */
  "aria-label": string;
  /** `tablist` si las opciones conmutan vistas; `group` para toggles genéricos. */
  role?: "tablist" | "group";
  className?: string;
};

type HighlightRect = { left: number; width: number } | null;

/**
 * Segmented control sobre shadcn/ui ToggleGroup (Radix). Dibuja un
 * highlight absoluto detrás del item activo que se desliza con
 * transición CSS al cambiar el value (mide por DOM + ResizeObserver).
 *
 * Tamaño estándar: contenedor h-9, items h-7, ambos `rounded-full` (pill)
 * — coherente con los otros triggers del DS.
 * `@media (prefers-reduced-motion: reduce)` deshabilita la transición.
 */
export function SegmentedToggle<V extends string>({
  value,
  onChange,
  options,
  role = "group",
  className,
  "aria-label": ariaLabel,
}: SegmentedToggleProps<V>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [rect, setRect] = useState<HighlightRect>(null);
  const [ready, setReady] = useState(false);

  const measure = useCallback(() => {
    const container = containerRef.current;
    const active = itemRefs.current.get(value);
    if (!container || !active) {
      setRect(null);
      return;
    }
    const containerBox = container.getBoundingClientRect();
    const itemBox = active.getBoundingClientRect();
    setRect({
      left: itemBox.left - containerBox.left,
      width: itemBox.width,
    });
  }, [value]);

  useLayoutEffect(() => {
    measure();
    const t = window.setTimeout(() => setReady(true), 0);
    return () => window.clearTimeout(t);
  }, [measure]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(container);
    itemRefs.current.forEach((el) => ro.observe(el));
    return () => ro.disconnect();
    // Deps: `options.length` es suficiente — solo re-instanciamos el
    // ResizeObserver si cambia la cantidad de items. Usar el array
    // entero como dep causaba re-observe loops cuando el padre
    // pasaba el array inline sin memoize.
  }, [measure, options.length]);

  const setItemRef = useCallback(
    (key: string) => (el: HTMLButtonElement | null) => {
      if (el) itemRefs.current.set(key, el);
      else itemRefs.current.delete(key);
    },
    [],
  );

  return (
    <ToggleGroup
      ref={containerRef}
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as V);
      }}
      role={role}
      aria-label={ariaLabel}
      className={cn(
        // `justify-self-start` evita que se estire en padres con
        // `display: grid` (p. ej. el grid del campo de modo en Evaluadores).
        // En flex `justify-self` se ignora, asi que no afecta los topbars.
        "relative inline-flex h-9 w-fit max-w-fit shrink-0 items-center gap-1 self-start justify-self-start rounded-full border border-line bg-bg-sunk p-1 shadow-inset",
        className,
      )}
    >
      {rect ? (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-1 bottom-1 rounded-full bg-ink shadow-sm",
            "transition-[transform,width] duration-[var(--dur-base)] ease-spring",
            ready ? "opacity-100" : "opacity-0",
            "motion-reduce:transition-none",
          )}
          style={{
            transform: `translateX(${rect.left - 4}px)`,
            width: `${rect.width}px`,
            left: 4,
          }}
        />
      ) : null}
      {options.map((opt) => (
        <ToggleGroupItem
          key={opt.value}
          ref={setItemRef(opt.value)}
          value={opt.value}
          // Fallback a `value` cuando el label no es string (ej. <Trans/>
          // o un ícono) para no dejar al item sin nombre accesible.
          aria-label={typeof opt.label === "string" ? opt.label : opt.value}
          className={cn(
            "relative z-[1] h-7 min-w-0 rounded-full bg-transparent px-3 font-mono text-xxs tracking-wide uppercase transition-colors",
            "hover:bg-transparent data-[state=off]:text-ink-mute data-[state=off]:hover:text-ink",
            "data-[state=on]:bg-transparent data-[state=on]:text-bg",
          )}
        >
          {opt.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
