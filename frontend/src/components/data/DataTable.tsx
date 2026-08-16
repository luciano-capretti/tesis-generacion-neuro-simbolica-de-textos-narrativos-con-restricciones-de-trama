import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// DATA · DataTable
// ─────────────────────────────────────────────────────────────────────────────

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  isLoading?: boolean;
  emptyState?: ReactNode;
  /** Opt-in column sorting. */
  sortable?: boolean;
  /** Opt-in pagination. `true` => pageSize 10; objeto => pageSize custom. */
  paginated?: boolean | { pageSize: number };
  /** Para skeleton rows mientras carga (default = pageSize si paginated, sino 5). */
  loadingRowCount?: number;
  className?: string;
  /** Sufijo de aria-label para a11y (ej: "evaluadores"). */
  ariaLabel?: string;
}

export function DataTable<T>({
  data,
  columns,
  isLoading,
  emptyState,
  sortable = false,
  paginated = false,
  loadingRowCount,
  className,
  ariaLabel,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const [sorting, setSorting] = useState<SortingState>([]);
  const pageSize = useMemo(() => {
    if (!paginated) return undefined;
    return typeof paginated === "object" ? paginated.pageSize : 10;
  }, [paginated]);

  const table = useReactTable({
    data,
    columns,
    state: { sorting: sortable ? sorting : [] },
    onSortingChange: sortable ? setSorting : undefined,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: sortable ? getSortedRowModel() : undefined,
    getPaginationRowModel: paginated ? getPaginationRowModel() : undefined,
    initialState: pageSize ? { pagination: { pageSize, pageIndex: 0 } } : undefined,
  });

  const skeletonRows = loadingRowCount ?? pageSize ?? 5;
  const headerGroups = table.getHeaderGroups();
  const rows = table.getRowModel().rows;
  const showEmpty = !isLoading && rows.length === 0;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <Table aria-label={ariaLabel}>
        <TableHeader>
          {headerGroups.map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => {
                const canSort = sortable && header.column.getCanSort();
                const sortDir = header.column.getIsSorted();
                return (
                  <TableHead
                    key={header.id}
                    aria-sort={
                      sortDir === "asc"
                        ? "ascending"
                        : sortDir === "desc"
                          ? "descending"
                          : undefined
                    }
                  >
                    {header.isPlaceholder ? null : canSort ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <span aria-hidden className="text-xs leading-none">
                          {sortDir === "asc" ? "▲" : sortDir === "desc" ? "▼" : "↕"}
                        </span>
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {isLoading
            ? Array.from({ length: skeletonRows }).map((_, i) => (
                <TableRow key={`sk-${i}`}>
                  {columns.map((_col, c) => (
                    <TableCell key={c}>
                      <Skeleton className="h-4 w-full max-w-48" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
          {showEmpty && (
            <TableRow>
              <TableCell colSpan={columns.length} className="p-0">
                {emptyState ?? (
                  <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                    {t("common.dataTable.empty")}
                  </div>
                )}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {paginated && rows.length > 0 && (
        <DataTablePagination
          pageIndex={table.getState().pagination.pageIndex}
          pageCount={table.getPageCount()}
          canPrev={table.getCanPreviousPage()}
          canNext={table.getCanNextPage()}
          onPrev={() => table.previousPage()}
          onNext={() => table.nextPage()}
        />
      )}
    </div>
  );
}

interface PaginationProps {
  pageIndex: number;
  pageCount: number;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

function DataTablePagination({
  pageIndex,
  pageCount,
  canPrev,
  canNext,
  onPrev,
  onNext,
}: PaginationProps) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-end gap-3 text-sm text-muted-foreground">
      <span>
        {t("common.dataTable.page", {
          current: pageIndex + 1,
          total: Math.max(pageCount, 1),
        })}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onPrev}
        disabled={!canPrev}
        aria-label={t("common.dataTable.prev")}
      >
        ←
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onNext}
        disabled={!canNext}
        aria-label={t("common.dataTable.next")}
      >
        →
      </Button>
    </div>
  );
}
