import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · PaginationBar
// ─────────────────────────────────────────────────────────────────────────────

export function PaginationBar({
  page,
  total,
  pageSize,
  onChange,
  loading,
}: {
  page: number;
  total: number;
  pageSize: number;
  onChange: (next: number) => void;
  loading?: boolean;
}) {
  const { t } = useTranslation();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : page * pageSize + 1;
  const to = Math.min(total, (page + 1) * pageSize);
  const canPrev = page > 0 && !loading;
  const canNext = page + 1 < totalPages && !loading;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-5 py-3 font-mono text-xs tracking-wide text-ink-mute">
      <span>
        {total === 0
          ? t("admin.pagination.empty")
          : t("admin.pagination.range", {
              from,
              to,
              total: total.toLocaleString(),
            })}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          disabled={!canPrev}
          onClick={() => onChange(Math.max(0, page - 1))}
          className="h-7 w-7 rounded-full p-0"
          aria-label={t("admin.pagination.prev")}
        >
          <ChevronLeft className="size-3.5" aria-hidden />
        </Button>
        <span className="tnum px-1.5 text-ink-soft">
          {page + 1} / {totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={!canNext}
          onClick={() => onChange(Math.min(totalPages - 1, page + 1))}
          className="h-7 w-7 rounded-full p-0"
          aria-label={t("admin.pagination.next")}
        >
          <ChevronRight className="size-3.5" aria-hidden />
        </Button>
      </div>
    </div>
  );
}
