import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { keepPreviousData } from "@tanstack/react-query";
import {
  EmptyState,
  EmptyIconBook,
  SegmentedToggle,
  Skeleton,
  SkeletonText,
} from "../../components";
import { Button } from "@/components/ui/button";
import { useAuth } from "../../context/AuthContext";
import { ApiError } from "@/api/client";
import type { MyGenerationItem } from "@/types/api";
import {
  useMyGenerations,
  useMyGenerationsModes,
  type MyGenerationsOrder,
  type MyGenerationsQuery,
} from "@/api/queries/stories";
import { useToggleFavorite } from "@/hooks/useToggleFavorite";
import { MyGenerationListItem } from "../../components/misGeneraciones/MyGenerationListItem";
import {
  MyGenerationsToolbar,
  type DateRange,
} from "../../components/misGeneraciones/MyGenerationsToolbar";
import { Shelf } from "../../components/library/Shelf";
import { ShelfSkeleton } from "../../components/library/ShelfSkeleton";
import { LibraryEmpty } from "../../components/library/LibraryEmpty";
import { useListDensity } from "@/hooks/useListDensity";

// ─────────────────────────────────────────────────────────────────────────────
// PAGE · MisGeneraciones
// ─────────────────────────────────────────────────────────────────────────────

const PAGE_SIZE = 10;
const SHELF_LIMIT = 500;
const EMPTY_ITEMS: MyGenerationItem[] = [];

export default function MisGeneraciones() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const toggleFavorite = useToggleFavorite();
  const [listDensity, , toggleListDensity] = useListDensity();
  // Vista de la biblioteca: "list" (cards) o "shelf" (lomos apilados).
  // Persistimos la preferencia en localStorage para que el usuario no
  // tenga que volver a elegir cada vez. El fallback dinámico (≥ 4 ítems
  // → shelf) se aplica sólo cuando no hay preferencia guardada aún.
  const [listView, setListView] = useState<"list" | "shelf">(() => {
    if (typeof window === "undefined") return "list";
    const saved = window.localStorage.getItem("mygen:view");
    return saved === "shelf" || saved === "list" ? saved : "list";
  });
  const [hasExplicitView, setHasExplicitView] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("mygen:view") != null;
  });
  const changeListView = useCallback((next: "list" | "shelf") => {
    setListView(next);
    setHasExplicitView(true);
    try {
      window.localStorage.setItem("mygen:view", next);
    } catch {
      /* storage puede estar deshabilitado; es ok */
    }
  }, []);
  const modesQuery = useMyGenerationsModes({ enabled: Boolean(user) });
  const availableModes = useMemo(() => modesQuery.data?.items ?? [], [modesQuery.data]);

  // Filtros: texto libre, modo, rango de fechas, mes (YYYY-MM), orden.
  const [qInput, setQInput] = useState<string>(searchParams.get("q") ?? "");
  const [qDebounced, setQDebounced] = useState<string>(searchParams.get("q") ?? "");
  const selectedMode = searchParams.get("mode") ?? "";
  const rangeParam = (searchParams.get("range") ?? "all") as DateRange;
  const orderParam = (searchParams.get("order") === "asc" ? "asc" : "desc") as MyGenerationsOrder;
  const monthParam = searchParams.get("month"); // "YYYY-MM" | null
  const favoritesParam = searchParams.get("favorites") === "1";
  const monthValue = useMemo(() => {
    if (!monthParam) return null;
    const m = /^(\d{4})-(\d{2})$/.exec(monthParam);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    if (mo < 0 || mo > 11) return null;
    return { year: y, month: mo };
  }, [monthParam]);

  // Debounce de la búsqueda: 300ms sin teclear → commit.
  useEffect(() => {
    const id = window.setTimeout(() => setQDebounced(qInput), 300);
    return () => window.clearTimeout(id);
  }, [qInput]);

  const pageParam = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const currentPage = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;

  const updateFilter = useCallback(
    (key: "q" | "mode" | "range" | "order" | "month" | "favorites", value: string) => {
      setSearchParams(
        (prev) => {
          const n = new URLSearchParams(prev);
          if (
            !value ||
            (key === "range" && value === "all") ||
            (key === "order" && value === "desc") ||
            (key === "favorites" && value !== "1")
          ) {
            n.delete(key);
          } else {
            n.set(key, value);
          }
          // Cambiar un filtro vuelve a página 1.
          n.delete("page");
          return n;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // Mantener el query param `q` sincronizado con el debounced (una sola fuente para el backend).
  useEffect(() => {
    if ((searchParams.get("q") ?? "") !== qDebounced) {
      updateFilter("q", qDebounced);
    }
  }, [qDebounced, searchParams, updateFilter]);

  const availableModeOptions = useMemo(
    () =>
      availableModes.map((id) => ({
        value: id,
        label: t(`req.modeNames.${id}`, { defaultValue: id }),
      })),
    [availableModes, t],
  );

  const createdAfterIso = useMemo(() => {
    // Si hay filtro de mes explícito, gana sobre el rango relativo y
    // enviamos el primer día del mes seleccionado (00:00 local).
    if (monthValue) {
      return new Date(monthValue.year, monthValue.month, 1).toISOString();
    }
    if (rangeParam === "all") return undefined;
    const now = new Date();
    const ms =
      rangeParam === "today"
        ? 24 * 60 * 60 * 1000
        : rangeParam === "7d"
          ? 7 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;
    return new Date(now.getTime() - ms).toISOString();
  }, [rangeParam, monthValue]);

  // Cota superior del mes (primer día del mes siguiente). El backend no
  // expone createdBefore, así que el recorte de cola va client-side.
  const createdBeforeIso = useMemo(() => {
    if (!monthValue) return null;
    return new Date(monthValue.year, monthValue.month + 1, 1).toISOString();
  }, [monthValue]);

  const handleMonthChange = useCallback(
    (v: { year: number; month: number } | null) => {
      if (!v) {
        updateFilter("month", "");
        return;
      }
      updateFilter("month", `${v.year}-${String(v.month + 1).padStart(2, "0")}`);
    },
    [updateFilter],
  );

  // Modo de fetch: si el usuario eligió explícitamente una vista,
  // respetala; si no, asumimos "shelf" y traemos todos los cuentos.
  // Esto evita que el fallback dinámico (≥4 items → shelf) se muestre
  // con sólo 10 lomos porque se fetcheó como list.
  const fetchMode: "list" | "shelf" = hasExplicitView ? listView : "shelf";
  const listParams: MyGenerationsQuery = useMemo(
    () => ({
      limit: fetchMode === "shelf" ? SHELF_LIMIT : PAGE_SIZE,
      offset: fetchMode === "shelf" ? 0 : (currentPage - 1) * PAGE_SIZE,
      q: qDebounced || undefined,
      modeId: selectedMode || undefined,
      createdAfter: createdAfterIso,
      order: orderParam,
      favorites: favoritesParam || undefined,
    }),
    [fetchMode, currentPage, qDebounced, selectedMode, createdAfterIso, orderParam, favoritesParam],
  );

  const listQ = useMyGenerations(listParams, {
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  });
  const items = listQ.data?.items ?? EMPTY_ITEMS;
  const listTotal = listQ.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(listTotal / PAGE_SIZE));
  const goToPage = useCallback(
    (next: number) => {
      const safe = Math.max(1, Math.min(totalPages, next));
      setSearchParams(
        (prev) => {
          const n = new URLSearchParams(prev);
          if (safe === 1) n.delete("page");
          else n.set("page", String(safe));
          return n;
        },
        { replace: true },
      );
    },
    [setSearchParams, totalPages],
  );
  const listLoading = listQ.isPending;
  const listError = listQ.error
    ? listQ.error instanceof ApiError
      ? listQ.error.detail
      : t("common.errorGeneric")
    : null;

  useEffect(() => {
    if (listQ.error instanceof ApiError && listQ.error.status === 401) {
      navigate("/login", { state: { from: "/mis-generaciones" } });
    }
  }, [listQ.error, navigate]);

  // Una vez que el fallback dinámico levantó la estantería (≥ 4 cuentos
  // sin filtro), promovemos esa decisión a "explícita" para que los
  // filtros posteriores que devuelvan menos resultados no te manden de
  // golpe a la vista lista. Si el usuario quiere lista, usa el toggle.
  useEffect(() => {
    if (hasExplicitView) return;
    if (listTotal >= 4) changeListView("shelf");
  }, [hasExplicitView, listTotal, changeListView]);

  const handleToggleFavorite = useCallback(
    (id: string, next: boolean) => {
      void toggleFavorite(id, next).catch(() => {});
    },
    [toggleFavorite],
  );

  if (!user) return null;

  // Client-side cut-off para el filtro de mes (el backend sólo expone
  // createdAfter, así que la cota superior la aplicamos acá).
  const displayedItems = createdBeforeIso
    ? items.filter((it) => !it.created_at || it.created_at < createdBeforeIso)
    : items;
  const displayedTotal = monthValue ? displayedItems.length : listTotal;

  // Fallback dinámico para la vista: sin preferencia guardada, mostramos
  // estantería cuando la colección ya tiene "peso" visual (≥ 4 cuentos);
  // de lo contrario, la lista clásica se lee mejor.
  const effectiveListView: "list" | "shelf" = hasExplicitView
    ? listView
    : displayedItems.length >= 4
      ? "shelf"
      : "list";

  return (
    <>
      <header className="mb-8 border-b border-line pb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="mb-2 font-mono text-xxs tracking-widest text-ink-mute uppercase">
              {t("myGen.listEyebrow")}
            </p>
            <h1 className="font-serif text-[clamp(28px,4vw,40px)] font-normal tracking-tight text-ink">
              {t("auth.myGenerationsTitle")}
            </h1>
            <p className="mt-2 max-w-[52ch] text-base leading-relaxed text-ink-soft">
              {t("myGen.listLead")}
            </p>
          </div>
          {displayedItems.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedToggle
                value={effectiveListView}
                onChange={(v) => changeListView(v as "list" | "shelf")}
                options={[
                  { value: "list", label: t("myGen.viewList") },
                  { value: "shelf", label: t("myGen.viewShelf") },
                ]}
                aria-label={t("myGen.viewAria")}
              />
              {effectiveListView === "list" ? (
                <SegmentedToggle
                  value={listDensity}
                  onChange={() => toggleListDensity()}
                  options={[
                    { value: "comfy", label: t("myGen.densityComfy") },
                    { value: "compact", label: t("myGen.densityCompact") },
                  ]}
                  aria-label={t("myGen.densityAria")}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </header>
      <MyGenerationsToolbar
        q={qInput}
        onQChange={setQInput}
        modes={availableModeOptions}
        selectedMode={selectedMode}
        onModeChange={(v) => updateFilter("mode", v)}
        range={rangeParam}
        onRangeChange={(v) => updateFilter("range", v)}
        order={orderParam}
        onOrderChange={(v) => updateFilter("order", v)}
        month={monthValue}
        onMonthChange={handleMonthChange}
        favorites={favoritesParam}
        onFavoritesChange={(v) => updateFilter("favorites", v ? "1" : "")}
        locale={i18n.language}
      />
      {listError ? (
        <div className="mb-6 rounded-r-xs border-l-2 border-amber-600 bg-amber-50 px-4 py-3 text-sm text-ink">
          {listError}
        </div>
      ) : null}
      {listLoading ? (
        effectiveListView === "shelf" ? (
          <ShelfSkeleton />
        ) : (
          <ul
            className="mygen-list flex flex-col gap-3"
            aria-busy="true"
            aria-label={t("common.loading")}
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <li key={i} className="mygen-list__item">
                <div className="rounded-md border border-line bg-surface px-4 py-5 sm:px-6 sm:py-6">
                  <div className="flex justify-between gap-3">
                    <Skeleton height={10} width="18%" />
                    <Skeleton height={10} width="22%" />
                  </div>
                  <div className="mt-3">
                    <Skeleton height={22} width="60%" />
                  </div>
                  <div className="mt-3">
                    <SkeletonText lines={2} lineHeight={12} />
                  </div>
                  <div className="mt-4 flex gap-2">
                    <Skeleton height={18} width={72} pill />
                    <Skeleton height={18} width={96} pill />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : displayedItems.length === 0 ? (
        qDebounced || selectedMode || rangeParam !== "all" || monthValue ? (
          <EmptyState.Root>
            <EmptyState.Icon>{EmptyIconBook}</EmptyState.Icon>
            <EmptyState.Title>{t("myGen.emptyFilteredTitle")}</EmptyState.Title>
            <EmptyState.Description>{t("myGen.emptyFilteredBody")}</EmptyState.Description>
            <EmptyState.Actions>
              <Button
                type="button"
                variant="link"
                onClick={() => {
                  setQInput("");
                  setSearchParams({}, { replace: true });
                }}
                className="h-auto gap-1 p-0 text-sm font-medium text-ink underline underline-offset-4 hover:text-accent-ink"
              >
                {t("myGen.emptyFilteredCta")}
              </Button>
            </EmptyState.Actions>
          </EmptyState.Root>
        ) : (
          <LibraryEmpty />
        )
      ) : (
        <>
          {effectiveListView === "shelf" ? (
            <Shelf items={displayedItems} total={displayedTotal} />
          ) : (
            <ul className="mygen-list flex flex-col gap-3">
              {displayedItems.map((it) => (
                <MyGenerationListItem
                  key={it.id}
                  item={it}
                  locale={i18n.language}
                  runColumnLabel={t("myGen.listRunColumn")}
                  density={listDensity}
                  onToggleFavorite={handleToggleFavorite}
                />
              ))}
            </ul>
          )}
          {effectiveListView === "list" && totalPages > 1 ? (
            <nav
              aria-label={t("myGen.paginationAria")}
              className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4 text-xs"
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                shape="round"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="text-ink-2 font-medium hover:text-ink"
              >
                ← {t("myGen.paginationPrev")}
              </Button>
              <p className="font-mono text-xs tracking-wide text-ink-mute">
                {t("myGen.paginationStatus", {
                  page: currentPage,
                  total: totalPages,
                  items: listTotal,
                })}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                shape="round"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= totalPages}
                className="text-ink-2 font-medium hover:text-ink"
              >
                {t("myGen.paginationNext")} →
              </Button>
            </nav>
          ) : null}
        </>
      )}
    </>
  );
}
