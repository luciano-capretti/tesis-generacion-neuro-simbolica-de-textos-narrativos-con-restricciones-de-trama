import { memo, useMemo } from "react";
import { Heart, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SegmentedToggle } from "../SegmentedToggle";
import { MonthPicker, type MonthPickerValue } from "../MonthPicker";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Button } from "../ui/button";
import { cn } from "../../lib/cn";
import type { MyGenerationsOrder } from "@/api/queries/stories";

// ─────────────────────────────────────────────────────────────────────────────
// MIS GENERACIONES · MyGenerationsToolbar
// ─────────────────────────────────────────────────────────────────────────────

export type DateRange = "all" | "today" | "7d" | "30d";

export type ModeOption = { value: string; label: string };

export type MyGenerationsToolbarProps = {
  q: string;
  onQChange: (v: string) => void;
  modes: ModeOption[];
  selectedMode: string;
  onModeChange: (v: string) => void;
  range: DateRange;
  onRangeChange: (v: DateRange) => void;
  order: MyGenerationsOrder;
  onOrderChange: (v: MyGenerationsOrder) => void;
  month: MonthPickerValue;
  onMonthChange: (v: MonthPickerValue) => void;
  favorites: boolean;
  onFavoritesChange: (v: boolean) => void;
  locale: string;
};

/** Sentinel para representar "todos los modos" — Radix Select no
 *  permite value="" en un SelectItem. */
const ALL_MODES = "__all__";

function MyGenerationsToolbarInner({
  q,
  onQChange,
  modes,
  selectedMode,
  onModeChange,
  range,
  onRangeChange,
  order,
  onOrderChange,
  month,
  onMonthChange,
  favorites,
  onFavoritesChange,
  locale,
}: MyGenerationsToolbarProps) {
  const { t } = useTranslation();

  const rangeOptions = useMemo(
    () =>
      [
        { value: "all", label: t("myGen.filterRangeAll") },
        { value: "today", label: t("myGen.filterRangeToday") },
        { value: "7d", label: t("myGen.filterRange7d") },
        { value: "30d", label: t("myGen.filterRange30d") },
      ] as [
        { value: DateRange; label: string },
        { value: DateRange; label: string },
        ...{ value: DateRange; label: string }[],
      ],
    [t],
  );

  return (
    <div className="mb-5 flex flex-col gap-3 rounded-md border border-line bg-surface p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor="mygen-search" className="sr-only">
          {t("myGen.filterSearchLabel")}
        </label>
        <div className="relative flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-mute"
          />
          <Input
            id="mygen-search"
            type="search"
            value={q}
            onChange={(e) => onQChange(e.target.value)}
            placeholder={t("myGen.filterSearchPlaceholder")}
            className={cn(
              "h-9 w-full rounded-full border-line bg-bg-sunk pr-3 pl-9 text-sm text-ink shadow-none",
              "placeholder:text-ink-mute hover:border-ink-mute",
              "focus-visible:border-ink focus-visible:ring-[3px] focus-visible:ring-[oklch(0.58_0.12_40_/.18)]",
            )}
          />
        </div>

        <Button
          type="button"
          variant="ghost"
          shape="round"
          onClick={() => onFavoritesChange(!favorites)}
          aria-pressed={favorites}
          aria-label={t("myGen.filterFavoritesAria")}
          className={cn(
            "h-9 shrink-0 gap-1.5 border px-3 text-xs font-medium transition-colors duration-150 hover:bg-transparent [&_svg]:size-3.5",
            "focus-visible:ring-[3px] focus-visible:ring-[oklch(0.58_0.12_40_/.18)]",
            favorites
              ? "border-danger bg-danger/12 text-danger hover:text-danger"
              : "border-line bg-bg-sunk text-ink-mute hover:border-ink-mute hover:text-ink",
          )}
        >
          <Heart
            aria-hidden
            className={cn(
              "h-3.5 w-3.5 transition-colors duration-150",
              favorites ? "fill-danger" : "fill-none",
            )}
            strokeWidth={favorites ? 2 : 1.75}
          />
          <span className="hidden sm:inline">{t("myGen.filterFavorites")}</span>
        </Button>

        {modes.length > 0 ? (
          <div className="flex items-center gap-2 sm:w-56">
            <Select
              value={selectedMode === "" ? ALL_MODES : selectedMode}
              onValueChange={(v) => onModeChange(v === ALL_MODES ? "" : v)}
            >
              <SelectTrigger
                id="mygen-mode"
                aria-label={t("myGen.filterModeLabel")}
                className={cn(
                  "h-9 w-full min-w-0 rounded-full border-line bg-bg-sunk px-3 text-sm text-ink shadow-none",
                  "hover:border-ink-mute",
                  "focus-visible:border-ink focus-visible:ring-[3px] focus-visible:ring-[oklch(0.58_0.12_40_/.18)]",
                  "data-[state=open]:border-ink",
                  "[&>span]:block [&>span]:truncate",
                )}
              >
                <SelectValue placeholder={t("myGen.filterModeAll")} />
              </SelectTrigger>
              <SelectContent className="rounded-sm border-line bg-surface shadow-popover">
                <SelectItem
                  value={ALL_MODES}
                  className="text-sm text-ink focus:bg-bg-sunk focus:text-ink"
                >
                  {t("myGen.filterModeAll")}
                </SelectItem>
                {modes.map((m) => (
                  <SelectItem
                    key={m.value}
                    value={m.value}
                    className="text-sm text-ink focus:bg-bg-sunk focus:text-ink"
                  >
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedToggle
            value={range}
            onChange={(v) => onRangeChange(v)}
            options={rangeOptions}
            aria-label={t("myGen.filterRangeAria")}
          />
          <MonthPicker
            value={month}
            onChange={onMonthChange}
            locale={locale}
            ariaLabel={t("myGen.filterMonthAria")}
            placeholder={t("myGen.filterMonthPlaceholder")}
            clearLabel={t("myGen.filterMonthClear")}
          />
        </div>

        <SegmentedToggle
          value={order}
          onChange={(v) => onOrderChange(v)}
          options={[
            { value: "desc", label: t("myGen.filterOrderDesc") },
            { value: "asc", label: t("myGen.filterOrderAsc") },
          ]}
          aria-label={t("myGen.filterOrderAria")}
        />
      </div>
    </div>
  );
}

export const MyGenerationsToolbar = memo(MyGenerationsToolbarInner);
