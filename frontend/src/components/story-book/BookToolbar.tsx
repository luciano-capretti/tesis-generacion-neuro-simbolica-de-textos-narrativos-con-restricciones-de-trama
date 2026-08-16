import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn";
import { Button } from "../ui/button";

// ─────────────────────────────────────────────────────────────────────────────
// STORY-BOOK · BookToolbar
// ─────────────────────────────────────────────────────────────────────────────

type BookToolbarProps = {
  /** Texto del número: "1", "4–5" (spread) o el total (contratapa). */
  pageLabel: string;
  total: number;
  /** Posición del libro: deshabilita ‹ en la tapa y › en la contratapa. */
  pos: "cover" | "spread" | "back";
  onPrev: () => void;
  onNext: () => void;
};

/** Píldora flotante top-center del escenario (cf. `.pager` del prototipo). */
export function BookToolbar({ pageLabel, total, pos, onPrev, onNext }: BookToolbarProps) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        "absolute top-5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-4",
        "rounded-full border border-line bg-surface-raised py-1.5 pr-2 pl-5",
        "shadow-sm",
      )}
    >
      <span className="font-mono text-xxs tracking-caps whitespace-nowrap text-ink-mute uppercase">
        {t("bookToolbar.page")}{" "}
        <strong className="mx-0.5 font-display text-base font-normal tracking-normal text-ink normal-case italic">
          {pageLabel}
        </strong>{" "}
        {t("bookToolbar.ofTotal", { total })}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="icon"
          shape="round"
          className="size-8 text-base leading-none"
          onClick={onPrev}
          disabled={pos === "cover"}
          aria-label={t("bookToolbar.prevPage")}
        >
          ‹
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          shape="round"
          className="size-8 text-base leading-none"
          onClick={onNext}
          disabled={pos === "back"}
          aria-label={t("bookToolbar.nextPage")}
        >
          ›
        </Button>
      </div>
    </div>
  );
}
