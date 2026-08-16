import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "../lib/cn";
import { Button } from "@/components/ui/button";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · FlowCard
// ─────────────────────────────────────────────────────────────────────────────

interface FlowCardProps {
  idx: string;
  title: string | ReactNode;
  description: string;
  /** Texto del botón de la barra CTA que se despliega al seleccionar. */
  ctaLabel?: string;
  /** Rótulo mono de la barra CTA (p. ej. "Flujo elegido"). */
  ctaHint?: string;
  selected?: boolean;
  /** Selecciona el flujo (no navega). */
  onSelect?: () => void;
  /** Activa el flujo seleccionado (navega). */
  onStart?: () => void;
  onHover?: () => void;
}

/**
 * Card radio del landing. El raíz es un `div[role=radio]` (no un `<button>`)
 * para poder anidar el `Button` real de la barra CTA sin caer en button-en-button.
 * Seleccionar despliega esa barra; el resto muestra la flecha animada.
 */
export function FlowCard({
  idx,
  title,
  description,
  ctaLabel,
  ctaHint,
  selected = false,
  onSelect,
  onStart,
  onHover,
}: FlowCardProps) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect?.();
    }
  };

  return (
    <div
      role="radio"
      aria-checked={selected}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      onMouseEnter={onHover}
      onFocus={onHover}
      className={cn(
        "group cursor-pointer overflow-hidden rounded-md border bg-surface text-left transition-all duration-200 ease-out",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        selected
          ? "-translate-y-px border-ink shadow-md"
          : "border-line hover:-translate-y-px hover:border-ink-mute hover:shadow-sm",
      )}
    >
      <div className="relative grid grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-4">
        {selected ? (
          <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-accent" />
        ) : null}
        <span
          className={cn(
            "self-stretch border-r border-line pr-3 font-mono text-xxs tracking-caps",
            "flex items-center",
            selected ? "text-accent-ink" : "text-ink-mute",
          )}
        >
          {idx}
        </span>
        <div className="min-w-0">
          <p className="font-display text-lg leading-tight font-normal tracking-normal text-ink [&_em]:italic">
            {title}
          </p>
          <p className="mt-0.5 max-w-[52ch] text-xs text-ink-soft">{description}</p>
        </div>
        <span
          className={cn(
            "font-serif text-2xl text-ink-faint italic transition-all duration-200 ease-out",
            "group-hover:translate-x-0.5 group-hover:text-accent-ink",
            selected && "opacity-0",
          )}
          aria-hidden
        >
          ⟶
        </span>
      </div>

      {selected && ctaLabel ? (
        <div className="flex items-center justify-between border-t border-line bg-accent-fog px-5 py-3">
          <span className="font-mono text-xxs tracking-widest text-accent-ink uppercase">
            {ctaHint}
          </span>
          <Button
            type="button"
            variant="accent"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onStart?.();
            }}
          >
            {ctaLabel} <span aria-hidden>⟶</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
