import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ApiError } from "@/api/client";
import { setGenerationFavorite } from "@/api/mutations/stories";
import type { MyGenerationDetail, MyGenerationsPage } from "@/types/api";
import { qk, qkFilters } from "@/api/keys";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useToggleFavorite
// ─────────────────────────────────────────────────────────────────────────────

/** Toggle de favorito con optimistic update sobre el cache TQ:
 *  - escribe el flip en `qk.stories.detail(id)` y en TODAS las listas
 *    cacheadas (predicate filtra solo `qk.stories.list`).
 *  - rollback completo si el backend falla.
 *  Reutilizado por la card de la lista y por el header del detail. */
export function useToggleFavorite() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useCallback(
    async (id: string, next: boolean) => {
      const detailKey = qk.stories.detail(id);
      const prevDetail = queryClient.getQueryData<MyGenerationDetail>(detailKey);
      const listsSnapshot = queryClient.getQueriesData<MyGenerationsPage>(qkFilters.storiesLists);

      queryClient.setQueryData<MyGenerationDetail>(detailKey, (d) =>
        d ? { ...d, is_favorite: next } : d,
      );
      queryClient.setQueriesData<MyGenerationsPage>(qkFilters.storiesLists, (prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((it) => (it.id === id ? { ...it, is_favorite: next } : it)),
            }
          : prev,
      );

      try {
        await setGenerationFavorite(id, next);
      } catch (e) {
        if (prevDetail) queryClient.setQueryData(detailKey, prevDetail);
        for (const [key, data] of listsSnapshot) {
          if (data) queryClient.setQueryData(key, data);
        }
        toast.error(
          e instanceof ApiError ? e.detail : t("common.errorGeneric"),
        );
        throw e;
      }
    },
    [queryClient, t],
  );
}
