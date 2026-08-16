import { forwardRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn";
import { AppQuill } from "./AppQuill";
import { HardcoverFrame } from "./HardcoverFrame";
import type { BookMetadata } from "./StoryBook";

// ─────────────────────────────────────────────────────────────────────────────
// STORY-BOOK · BookCover
// ─────────────────────────────────────────────────────────────────────────────

type BookCoverProps = {
  title: string;
  author?: string;
  metadata?: BookMetadata;
};

export const BookCover = forwardRef<HTMLDivElement, BookCoverProps>(function BookCover(
  { title, author, metadata },
  ref,
) {
  const { t } = useTranslation();
  const { modeLabel, modelHint, serial } = metadata ?? {};
  return (
    <HardcoverFrame
      ref={ref}
      top={
        <>
          <div
            className={cn(
              "grid h-9 w-9 place-items-center rounded-full",
              "border border-white/45",
              "bg-black/14 text-book-paper",
              "shadow-[inset_0_1px_0_oklch(1_0_0_/_0.15)]",
            )}
            aria-hidden
          >
            <AppQuill size={20} />
          </div>
          <p className="m-0 text-center font-mono text-xxs tracking-book text-white/82 uppercase">
            {t("book.cover.brand")}
          </p>
          {serial ? (
            <p className="m-0 font-mono text-xxs tracking-eyebrow text-white/66 uppercase">
              № {serial} · mmxxvi
            </p>
          ) : null}
        </>
      }
      middle={
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-1 py-2">
          <h3
            className={cn(
              "m-0 text-center font-display text-balance",
              "text-[clamp(24px,2.8vw,38px)] leading-tight font-normal",
              "tracking-tight text-book-paper",
              "[text-shadow:0_1px_0_oklch(0_0_0_/_0.14)]",
              // py le da aire a los descenders (j, y, g, p) — sin esto
              // los rabos se cortan contra el borde de la banda.
              "py-[0.12em]",
              // Los títulos-slug (6+ líneas) expulsan regla y autor de la banda.
              "line-clamp-4",
            )}
          >
            {title}
          </h3>
          <div className="relative mt-4 h-px w-13.5 bg-book-foil/50" aria-hidden>
            <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-xxs leading-none tracking-eyebrow text-book-foil/80">
              · ❦ ·
            </span>
          </div>
          {/* Autor acá y no en el pie: a 12px (piso a11y) tres segmentos no
              entran en tapas angostas y el nombre quedaba truncado. */}
          {author ? (
            <p className="m-0 mt-4 max-w-[90%] truncate text-center font-display text-sm leading-snug tracking-normal italic text-book-paper">
              {t("book.cover.storyBy", { author })}
            </p>
          ) : null}
        </div>
      }
      bottom={
        <div
          className={cn(
            "flex w-full items-baseline justify-between gap-3",
            "font-mono text-xxs tracking-caps text-white/62 uppercase",
          )}
        >
          {modeLabel ? <span>{modeLabel}</span> : <span />}
          {modelHint ? <span className="truncate">{modelHint}</span> : <span />}
        </div>
      }
    />
  );
});
