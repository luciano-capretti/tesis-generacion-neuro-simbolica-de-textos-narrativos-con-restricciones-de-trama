import { Eyebrow } from "@/components/primitives";

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · SectionHead
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Encabezado editorial de sección: número romano a la izquierda (muy
 * grande, italic) como en un libro, y título + lede alineados a la
 * misma baseline. El romano funciona también como ancla visual para
 * que la vista se sienta "capitular" en vez de página web plana.
 */
export function SectionHead({
  roman,
  eyebrow,
  title,
  lede,
}: {
  roman: string;
  eyebrow: string;
  title: string;
  lede: string;
}) {
  return (
    <div className="mb-10 grid grid-cols-1 items-start gap-3 border-t border-line pt-8 sm:grid-cols-[auto_1fr] sm:gap-6">
      <p
        className="m-0 font-display leading-none text-accent-ink/90 italic select-none"
        style={{ fontSize: "clamp(40px, 6vw, 88px)", fontWeight: 400 }}
        aria-hidden
      >
        {roman}
      </p>
      <div className="min-w-0 sm:pt-2">
        <Eyebrow tracking="tight" className="mb-2 text-ink-mute">
          {eyebrow}
        </Eyebrow>
        <h2
          className="m-0 mb-3 font-display leading-none font-normal tracking-tight text-ink italic"
          style={{ fontSize: "clamp(28px, 3.2vw, 38px)" }}
        >
          {title}
        </h2>
        <p className="text-ink-2 m-0 max-w-[60ch] font-serif text-base leading-relaxed text-pretty">
          {lede}
        </p>
      </div>
    </div>
  );
}
