import { memo } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Heart } from "lucide-react";
import type { MyGenerationItem } from "@/types/api";
import type { ListDensity } from "@/hooks/useListDensity";
import { formatGenerationRunDate, relativeRunHint } from "../../lib/dateDisplay";
import { titleFromStory } from "../../lib/storyDisplay";
import { cn } from "../../lib/cn";
import { Tag } from "@/components/primitives";
import { Button } from "@/components/ui/button";

// ─────────────────────────────────────────────────────────────────────────────
// MIS GENERACIONES · MyGenerationListItem
// ─────────────────────────────────────────────────────────────────────────────

export type MyGenerationListItemProps = {
  item: MyGenerationItem;
  locale: string;
  runColumnLabel: string;
  density?: ListDensity;
  /** Toggle de favorito en la card. Si no se pasa, no se renderiza el botón. */
  onToggleFavorite?: (id: string, next: boolean) => void;
};

function MyGenerationListItemInner({
  item,
  locale,
  runColumnLabel,
  density = "comfy",
  onToggleFavorite,
}: MyGenerationListItemProps) {
  const { t } = useTranslation();
  const when = formatGenerationRunDate(item.created_at, locale);
  const rel = relativeRunHint(item.created_at, locale);
  const title = titleFromStory(item.preview, item.run_id);
  const compact = density === "compact";

  return (
    <li className="mygen-list__item">
      <Link
        to={`/mis-generaciones/${item.id}`}
        className={cn(
          "mygen-card group relative block no-underline",
          compact ? "px-4 py-3 sm:px-5 sm:py-3.5" : "px-4 py-5 sm:px-6 sm:py-6",
        )}
      >
        {/* franja de acento que aparece en hover / focus */}
        <span
          aria-hidden
          className="mygen-card__stripe pointer-events-none absolute inset-y-2 left-0 w-1 rounded-full bg-accent opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
        />

        <div className="flex items-baseline justify-between gap-3">
          <p className="font-mono text-xxs font-medium tracking-caps text-ink-mute uppercase">
            {runColumnLabel}
          </p>
          <div className="flex items-center gap-2">
            <time
              className="font-mono text-xxs tracking-wide text-ink-mute uppercase"
              dateTime={item.created_at ?? undefined}
              title={rel ?? undefined}
            >
              {when}
            </time>
            {onToggleFavorite ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                shape="round"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleFavorite(item.id, !item.is_favorite);
                }}
                aria-pressed={item.is_favorite}
                aria-label={item.is_favorite ? t("myGen.unfavorite") : t("myGen.favorite")}
                className={cn(
                  "h-6 w-6 transition-colors [&_svg]:size-3.5",
                  item.is_favorite
                    ? "text-danger hover:text-danger"
                    : "text-ink-mute hover:text-danger",
                )}
              >
                <Heart
                  aria-hidden
                  className={cn(
                    "h-3.5 w-3.5 transition-colors duration-150",
                    item.is_favorite ? "fill-danger" : "fill-none",
                  )}
                  strokeWidth={item.is_favorite ? 2 : 1.75}
                />
              </Button>
            ) : null}
          </div>
        </div>

        <h2
          className={cn(
            "mt-1.5 font-serif leading-tight font-normal tracking-tight text-ink transition-colors duration-150 group-hover:text-accent-ink",
            compact ? "text-lg" : "text-xl",
          )}
        >
          {title}
        </h2>

        {compact ? null : (
          <p className="mt-2.5 line-clamp-2 font-serif text-sm leading-relaxed text-ink-soft">
            {item.preview || "—"}
          </p>
        )}

        <div
          className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", compact ? "mt-2" : "mt-4")}
        >
          {item.mode_id ? (
            <Tag
              shape="pill"
              className="gap-1.5 border border-line bg-bg-sunk px-2.5 font-mono text-xxs font-normal tracking-wide text-ink-soft uppercase"
            >
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
              {item.mode_id}
            </Tag>
          ) : null}
          {item.model ? (
            <Tag
              shape="pill"
              className="border border-line-soft bg-transparent px-2.5 font-mono text-xs font-normal tracking-wide text-ink-mute"
            >
              {item.model}
            </Tag>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {rel ? (
              <span className="font-mono text-xs tracking-wide text-ink-faint">{rel}</span>
            ) : null}
            <span
              aria-hidden
              className="shrink-0 text-ink-mute transition duration-200 group-hover:translate-x-1 group-hover:text-accent-ink"
            >
              →
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

export const MyGenerationListItem = memo(MyGenerationListItemInner);
