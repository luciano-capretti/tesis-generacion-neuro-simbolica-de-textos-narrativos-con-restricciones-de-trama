import { forwardRef } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// STORY-BOOK · BookFinPage
// ─────────────────────────────────────────────────────────────────────────────

/** Beat page entre el último folio y la contratapa — sólo "fin" centrado.
 *  Siempre cae en página derecha (StoryBook balancea la paridad). */
export const BookFinPage = forwardRef<HTMLDivElement>(function BookFinPage(_props, ref) {
  return (
    <div
      ref={ref}
      data-side="R"
      className="storybook-leaf relative flex h-full w-full items-center justify-center overflow-hidden px-10 py-15"
    >
      <p className="m-0 font-display text-6xl leading-none tracking-tight text-leaf-accent italic">
        fin
      </p>
    </div>
  );
});
