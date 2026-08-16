// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · Ornament
// ─────────────────────────────────────────────────────────────────────────────

/** Ornament separador entre secciones — 3 diamantes minúsculos centrados. */
export function Ornament() {
  return (
    <div aria-hidden className="my-14 flex items-center justify-center gap-3 opacity-50">
      <span className="h-px w-12 bg-line" />
      <span className="h-[5px] w-[5px] rotate-45 bg-accent-ink/70" />
      <span className="h-[3px] w-[3px] rotate-45 bg-ink-mute" />
      <span className="h-[5px] w-[5px] rotate-45 bg-accent-ink/70" />
      <span className="h-px w-12 bg-line" />
    </div>
  );
}
