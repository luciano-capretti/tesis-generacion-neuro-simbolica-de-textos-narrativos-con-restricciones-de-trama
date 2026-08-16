import { forwardRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn";
import { renderStoryWithMarks } from "../misGeneraciones/StoryMarksPreview";
import { marksForParagraph, toRoman, type PageSlice } from "./splitIntoPages";
import type { StoryMark } from "@/types/story-marks";

// ─────────────────────────────────────────────────────────────────────────────
// STORY-BOOK · BookLeaf
// ─────────────────────────────────────────────────────────────────────────────

type BookLeafProps = {
  slice: PageSlice;
  pageIndex: number;
  /** Total de páginas del libro (tapa, hojas, fin, contratapa) para el folio. */
  bookTotal: number;
  /** Mitad del spread donde cae la hoja (orienta canto y canal del lomo). */
  side: "L" | "R";
  /** Cinta marcadora (solo la primera página derecha del libro). */
  showRibbon?: boolean;
  marks?: StoryMark[];
};

export const BookLeaf = forwardRef<HTMLDivElement, BookLeafProps>(function BookLeaf(
  { slice, pageIndex, bookTotal, side, showRibbon, marks },
  ref,
) {
  const { t } = useTranslation();
  const roman = `· ${toRoman(pageIndex + 1)} ·`;
  // Numeración global (la tapa es la página 1), consistente con el pager.
  const folio = pageIndex + 2;
  return (
    <div
      ref={ref}
      data-side={side}
      className={cn(
        "storybook-leaf relative h-full w-full overflow-hidden",
        // pb-20 (80px) = banda del folio (40) + fade (18) + aire; junto al
        // budget de splitIntoPages evita que el texto pise el folio.
        "px-9 pt-8 pb-20",
      )}
    >
      {showRibbon ? <span aria-hidden className="storybook-ribbon" /> : null}
      <div
        className={cn(
          "mb-5 flex font-mono text-xxs tracking-eyebrow uppercase",
          "text-leaf-mute",
          side === "L" ? "justify-end" : "justify-start",
        )}
      >
        <span>{roman}</span>
      </div>
      <div
        className={cn(
          "storybook-leaf__body",
          pageIndex === 0 && "storybook-leaf__body--drop",
          // text-[15.5px]/leading-[1.78]: magic numbers calibrados contra el
          // budget PAGE_CHARS de splitIntoPages — no snapear a escala (rompe la
          // paginación y el texto invade la banda del folio).
          "font-serif text-[15.5px] leading-[1.78] text-leaf-ink",
          "text-pretty",
        )}
      >
        {slice.paragraphs.map((p, pi) => (
          <p
            key={`${pageIndex}-${p.index}-${p.absStart}`}
            className="storybook-leaf__p"
            // Offset absoluto en el body — lo leen los handlers de
            // selección para saber dónde cae el range sin hacer indexOf.
            data-paragraph-offset={p.absStart}
            data-first={pageIndex === 0 && pi === 0 ? "true" : undefined}
          >
            {renderStoryWithMarks(p.text, marksForParagraph(marks, p))}
          </p>
        ))}
      </div>
      {/* Banda sólida + fade bajo el folio: enmascara el último renglón si
          el browser zoom desborda la estimación de splitIntoPages. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-10 h-4.5 bg-[linear-gradient(to_bottom,transparent,var(--color-leaf-lo))]"
      />
      <p
        className={cn(
          "absolute inset-x-0 bottom-0 m-0 flex h-10 items-end justify-center pb-3.5",
          "bg-leaf-lo font-display italic",
          "text-sm tracking-normal text-leaf-mute",
        )}
        aria-label={t("book.pageOf", { n: folio, total: bookTotal })}
      >
        {folio}
      </p>
    </div>
  );
});
