import { memo, useState, type CSSProperties, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Heart } from "lucide-react";
import type { MyGenerationItem } from "@/types/api";
import { spineTheme, spineHeight, spinePattern } from "../../lib/spineTheme";
import { titleFromStory } from "../../lib/storyDisplay";
import { cn } from "../../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// LIBRARY · BookSpine
// ─────────────────────────────────────────────────────────────────────────────

type DocumentWithVT = Document & {
  startViewTransition?: (cb: () => void) => { finished: Promise<void> };
};

function supportsViewTransitions(): boolean {
  return typeof (document as DocumentWithVT).startViewTransition === "function";
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export type BookSpineProps = {
  item: MyGenerationItem;
  serial: string;
};

/**
 * Lomo de libro. Hover = "asomarse": el lomo sube limpio (translateY) con
 * más sombra y brillo leve, sin tilt 3D (CSS transition). Click = navegar al
 * detalle en vista libro; si el browser soporta View Transitions API,
 * usamos `document.startViewTransition` para que el lomo se transforme
 * continuamente en la tapa del libro (shared element transition vía el
 * `view-transition-name: book-jump` aplicado en origen y destino).
 */
function BookSpineInner({ item, serial }: BookSpineProps) {
  const navigate = useNavigate();
  const [isJumping, setIsJumping] = useState(false);

  const title = titleFromStory(item.preview, item.run_id);
  const meta = [item.mode_id, item.model].filter(Boolean).join(" · ");
  const theme = spineTheme(item.id, item.mode_id);
  const height = spineHeight(item.preview);
  const pattern = spinePattern(item.id);
  const href = `/mis-generaciones/${item.id}?v=book`;

  const cssVars = {
    "--spine-bg": theme.bg,
    "--spine-foil": theme.foil,
    "--spine-rule": theme.rule,
    "--spine-band": theme.band,
  } as CSSProperties;

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    // Respetamos click con modificadores (new tab / window / guardar).
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (prefersReducedMotion() || !supportsViewTransitions()) return;
    e.preventDefault();
    setIsJumping(true);
    const vt = (document as DocumentWithVT).startViewTransition!(() => {
      navigate(href);
    });
    vt.finished.finally(() => setIsJumping(false));
  }

  return (
    <Link
      to={href}
      onClick={handleClick}
      aria-label={title}
      title={title}
      className={cn(
        "book-spine group relative block shrink-0 outline-none",
        "focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
        "rounded-t-xs focus-visible:ring-offset-bg",
      )}
      style={{
        ...cssVars,
        height: `${height}px`,
        width: "42px",
        // Durante la transición de vista marcamos el lomo clickeado con
        // `book-jump`; en el destino, el contenedor del libro lleva el
        // mismo nombre → el browser anima snapshot-a-snapshot.
        ...(isJumping ? ({ viewTransitionName: "book-jump" } as CSSProperties) : undefined),
      }}
    >
      {/* Tooltip que se asoma con el libro (decorativo; el nombre accesible ya
          es el aria-label del Link). Vive fuera del body (overflow-hidden) y
          se muestra en hover/focus. Con reduced-motion sólo cambia opacidad. */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute bottom-full left-1/2 z-[4] mb-4 w-max max-w-45 -translate-x-1/2",
          "rounded-sm bg-ink px-2.5 py-1.5 text-center shadow-tooltip",
          "scale-90 opacity-0 transition-all duration-200 ease-smooth",
          "group-hover:scale-100 group-hover:opacity-100",
          "group-focus-visible:scale-100 group-focus-visible:opacity-100",
          "motion-reduce:transition-none",
        )}
      >
        <span className="block font-display text-sm leading-tight text-bg italic">
          {title}
        </span>
        {meta ? (
          <span className="mt-0.5 block font-mono text-xs tracking-widest text-bg/70 uppercase">
            {meta}
          </span>
        ) : null}
      </span>
      <div
        className={cn(
          "book-spine__body relative flex h-full w-full flex-col items-center justify-between overflow-hidden",
          "rounded-t-xs pt-3.5 pb-3",
          "origin-bottom transition-[transform,box-shadow,filter] duration-260 ease-smooth",
          "shadow-[inset_2px_0_0_oklch(1_0_0_/_0.08),inset_-2px_0_0_oklch(0_0_0_/_0.14),0_4px_10px_oklch(0_0_0_/_0.10)]",
          // Hover = "asomarse": el lomo sube limpio (translateY) con más sombra
          // y brillo leve. Sin tilt 3D. El active asienta menos.
          "group-hover:[transform:translateY(-14px)]",
          "group-hover:shadow-[inset_2px_0_0_oklch(1_0_0_/_0.16),inset_-2px_0_0_oklch(0_0_0_/_0.22),0_22px_40px_oklch(0_0_0_/_0.22),0_8px_16px_oklch(0_0_0_/_0.14)]",
          "group-hover:[filter:brightness(1.06)]",
          "group-hover:z-[3]",
          "group-active:[transform:translateY(-8px)]",
          "group-focus-visible:[transform:translateY(-14px)]",
          "motion-reduce:[transform:none]!",
          "motion-reduce:transition-none",
          pattern === "dots" && "book-spine--dots",
          pattern === "lines" && "book-spine--lines",
          pattern === "waves" && "book-spine--waves",
        )}
        style={{ background: "var(--spine-bg)" }}
      >
        {item.is_favorite ? (
          <Heart
            aria-hidden
            className="relative z-[2] size-3"
            style={{ color: "var(--spine-foil)", fill: "var(--spine-foil)" }}
            strokeWidth={1.5}
          />
        ) : (
          <span
            aria-hidden
            className="relative z-[1] block h-px w-4"
            style={{ background: "var(--spine-foil)", opacity: 0.8 }}
          />
        )}
        <p
          className="relative z-[1] m-0 max-h-[calc(100%-40px)] overflow-hidden px-0.5 py-1 font-display text-sm leading-none font-normal tracking-normal text-ellipsis whitespace-nowrap italic"
          style={{
            color: "var(--spine-foil)",
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
          }}
        >
          {title}
        </p>
        <span
          className="relative z-[1] m-0 font-mono text-micro tracking-caps uppercase"
          style={{ color: "var(--spine-foil)", opacity: 0.68 }}
        >
          {serial}
        </span>
      </div>
    </Link>
  );
}

export const BookSpine = memo(BookSpineInner);
