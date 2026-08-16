import type { KeyboardEvent } from "react";
import { cn } from "../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · ModeCards
// ─────────────────────────────────────────────────────────────────────────────

export interface ModeCardOption<T extends string = string> {
  id: T;
  /** Rótulo mono superior, p. ej. "Modo 0". */
  eyebrow: string;
  /** Nombre display, p. ej. "Generación directa". */
  name: string;
  /** Tagline corta bajo el nombre. Vacío = se omite. */
  tagline?: string;
}

export interface ModeCardsProps<T extends string = string> {
  value: T;
  onChange: (id: T) => void;
  options: ModeCardOption<T>[];
  /** Etiqueta accesible del radiogroup. */
  ariaLabel: string;
  /** Columnas del grid las define el consumidor (Req 5 fichas, Ev 2). */
  className?: string;
}

/**
 * Radiogroup de fichas de modo. Cada ficha es un `div[role=radio]` (mismo patrón
 * que `FlowCard`: no es `<button>` nativo) con eyebrow / nombre / tagline. La ficha
 * activa se rellena en ink con texto invertido (paper) y una barra accent inferior,
 * espejando la inversión del `SegmentedToggle`.
 */
export function ModeCards<T extends string = string>({
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: ModeCardsProps<T>) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cn("grid gap-2", className)}>
      {options.map((opt) => {
        const checked = value === opt.id;
        const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onChange(opt.id);
          }
        };
        return (
          <div
            key={opt.id}
            role="radio"
            aria-checked={checked}
            tabIndex={0}
            onClick={() => onChange(opt.id)}
            onKeyDown={onKeyDown}
            className={cn(
              "group relative cursor-pointer overflow-hidden rounded-md border px-4 py-3 text-left transition-all duration-200 ease-out",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              // Barra accent inferior: visible solo cuando la ficha está activa.
              "after:absolute after:inset-x-0 after:bottom-0 after:h-1 after:bg-accent after:transition-opacity after:content-['']",
              checked
                ? "border-ink bg-ink shadow-md after:opacity-100"
                : "border-line bg-surface after:opacity-0 hover:-translate-y-px hover:border-ink-mute hover:shadow-sm",
            )}
          >
            <span
              className={cn(
                "block font-mono text-xxs tracking-caps uppercase",
                checked ? "text-bg opacity-70" : "text-ink-mute",
              )}
            >
              {opt.eyebrow}
            </span>
            <span
              className={cn(
                "mt-1 block font-display text-lg leading-tight font-normal tracking-normal",
                checked ? "text-bg" : "text-ink",
              )}
            >
              {opt.name}
            </span>
            {opt.tagline ? (
              <span
                className={cn(
                  "mt-1 block font-mono text-xxs leading-snug tracking-widest uppercase",
                  checked ? "text-bg opacity-70" : "text-ink-mute",
                )}
              >
                {opt.tagline}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
