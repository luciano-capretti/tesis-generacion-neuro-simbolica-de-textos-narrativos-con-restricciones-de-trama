import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Filter, ShieldCheck, ShieldOff } from "lucide-react";

import { EmptyState, Tag } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/api/client";
import type { AdminUserRow } from "@/types/api";
import { qk } from "@/api/keys";
import { useAdminUsers, type AdminUsersSortBy, type SortDir } from "@/api/queries/admin";
import { useSetAdminUserRole } from "@/api/mutations/admin";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

import { Panel } from "../../_components/Panel";
import { TableToolbar } from "../../_components/TableToolbar";
import { PAGE_SIZE, TABLE_HEAD_CELL, TABLE_HEAD_ROW, TABLE_ZEBRA, type RoleFilter } from "../shared";
import { PaginationBar } from "./PaginationBar";
import { SortableHead } from "./SortableHead";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · UsersTab
// ─────────────────────────────────────────────────────────────────────────────

interface UsersTabProps {
  /** Callback al click en "View activity" → parent cambia a activity tab + setea filtro. */
  onRequestActivityDrilldown: (email: string) => void;
}

export function UsersTab({ onRequestActivityDrilldown }: UsersTabProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [page, setPage] = useState(0);
  const [role, setRole] = useState<RoleFilter>("all");
  const [q, setQ] = useState("");
  const qDeb = useDebouncedValue(q, 350);
  const [sortBy, setSortBy] = useState<AdminUsersSortBy>("joined_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  useEffect(() => {
    setPage(0);
  }, [role, qDeb, sortBy, sortDir]);

  const result = useAdminUsers({
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
    role: role === "all" ? undefined : role,
    q: qDeb || undefined,
    sortBy,
    sortDir,
  });
  const items = result.data?.items ?? [];
  const total = result.data?.total ?? 0;
  const isLoading = result.isLoading;

  useEffect(() => {
    if (result.error)
      toast.error(
        result.error instanceof ApiError ? result.error.detail : t("admin.usersLoadError"),
      );
  }, [result.error, t]);

  // Optimistic update con snapshot/rollback. La query se invalida en onSuccess
  // (lo hace el hook), así que el server-truth pisa el optimismo si difiere.
  type SetRoleCtx = {
    snapshot: [readonly unknown[], { items: AdminUserRow[]; total: number } | undefined][];
  };
  const setRoleMut = useSetAdminUserRole<SetRoleCtx>({
    onMutate: async ({ userId, isAdmin }) => {
      await qc.cancelQueries({ queryKey: [...qk.admin.all(), "users"] });
      const snapshot = qc.getQueriesData<{ items: AdminUserRow[]; total: number }>({
        queryKey: [...qk.admin.all(), "users"],
      });
      snapshot.forEach(([key, data]) => {
        if (!data?.items) return;
        qc.setQueryData(key, {
          ...data,
          items: data.items.map((u) => (u.id === userId ? { ...u, is_admin: isAdmin } : u)),
        });
      });
      return { snapshot };
    },
    onError: (_err, _vars, ctx) => {
      ctx?.snapshot?.forEach(([key, data]) => qc.setQueryData(key, data));
    },
  });

  const toggleAdmin = (target: AdminUserRow) => {
    if (setRoleMut.isPending) return;
    if (user?.id === target.id && target.is_admin) {
      toast.error(t("admin.selfRevokeError"));
      return;
    }
    const nextValue = !target.is_admin;
    setRoleMut.mutate(
      { userId: target.id, isAdmin: nextValue },
      {
        onSuccess: () => {
          toast.success(
            nextValue
              ? t("admin.roleGranted", { email: target.email })
              : t("admin.roleRevoked", { email: target.email }),
          );
        },
        onError: (e) => {
          toast.error(e instanceof ApiError ? e.detail : t("admin.roleChangeError"));
        },
      },
    );
  };

  const toggleSort = (field: AdminUsersSortBy) => {
    if (sortBy === field) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortDir(
        field === "joined_at" || field === "gens" || field === "evals" || field === "is_admin"
          ? "desc"
          : "asc",
      );
    }
  };

  return (
    <Panel flushBody>
      <TableToolbar
        search={{
          value: q,
          onChange: setQ,
          placeholder: t("admin.filters.usersPlaceholder"),
        }}
      >
        <Select value={role} onValueChange={(v) => setRole(v as RoleFilter)}>
          <SelectTrigger className="h-9 w-32.5 border-line bg-bg-sunk font-mono text-xs tracking-wider uppercase">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("admin.filters.all")}</SelectItem>
            <SelectItem value="admin">{t("admin.filters.admins")}</SelectItem>
            <SelectItem value="user">{t("admin.filters.usersOnly")}</SelectItem>
          </SelectContent>
        </Select>
        {(role !== "all" || q) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setRole("all");
              setQ("");
            }}
            className="h-9 font-mono text-xs tracking-wider uppercase"
          >
            {t("admin.filters.clear")}
          </Button>
        )}
      </TableToolbar>
      <Table>
        <TableHeader>
          <TableRow className={TABLE_HEAD_ROW}>
            <SortableHead<AdminUsersSortBy>
              field="email"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
            >
              {t("admin.users.headEmail")}
            </SortableHead>
            <SortableHead<AdminUsersSortBy>
              field="display_name"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
            >
              {t("admin.users.headName")}
            </SortableHead>
            <SortableHead<AdminUsersSortBy>
              field="gens"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
              className="w-22.5"
              align="right"
            >
              {t("admin.users.headGens")}
            </SortableHead>
            <SortableHead<AdminUsersSortBy>
              field="evals"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
              className="w-22.5"
              align="right"
            >
              {t("admin.users.headEvals")}
            </SortableHead>
            <SortableHead<AdminUsersSortBy>
              field="joined_at"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
              className="w-37.5"
            >
              {t("admin.users.headJoined")}
            </SortableHead>
            <SortableHead<AdminUsersSortBy>
              field="is_admin"
              current={sortBy}
              dir={sortDir}
              onChange={toggleSort}
              className="w-20"
              align="right"
            >
              {t("admin.users.headRole")}
            </SortableHead>
            <TableHead className={`${TABLE_HEAD_CELL} w-50 text-right`}>
              {t("admin.users.headActions")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className={TABLE_ZEBRA}>
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={i} className="border-line-soft">
                <TableCell colSpan={7}>
                  <Skeleton className="h-5 w-full bg-line-soft" />
                </TableCell>
              </TableRow>
            ))
          ) : items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="py-0">
                <EmptyState.Inline>{t("admin.users.empty")}</EmptyState.Inline>
              </TableCell>
            </TableRow>
          ) : (
            items.map((u) => {
              const isSelf = user?.id === u.id;
              return (
                <TableRow
                  key={u.id}
                  className="cursor-pointer border-line-soft hover:bg-accent-fog"
                  onClick={() => navigate(`/admin/users/${u.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      navigate(`/admin/users/${u.id}`);
                    }
                  }}
                  tabIndex={0}
                  role="link"
                  aria-label={t("admin.users.openDrilldown", { email: u.email })}
                >
                  <TableCell className="font-mono text-xs text-ink">{u.email}</TableCell>
                  <TableCell className="text-sm text-ink-soft">{u.display_name ?? "—"}</TableCell>
                  <TableCell className="tnum text-right font-mono text-sm text-ink">
                    {u.gens}
                  </TableCell>
                  <TableCell className="tnum text-right font-mono text-sm text-ink">
                    {u.evals}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-ink-soft">
                    {u.joined_at ? new Date(u.joined_at).toLocaleDateString() : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    {u.is_admin ? (
                      <Tag tone="solid" shape="pill" className="px-2.5 font-mono text-xs">
                        {t("admin.users.roleAdmin")}
                      </Tag>
                    ) : (
                      <Tag
                        shape="pill"
                        className="border border-line bg-transparent px-2.5 font-mono text-xs text-ink-mute"
                      >
                        {t("admin.users.roleUser")}
                      </Tag>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRequestActivityDrilldown(u.email);
                        }}
                        className="h-7 gap-1.5 font-mono text-xs tracking-wider text-ink-soft uppercase hover:text-ink"
                        title={t("admin.users.viewActivityTitle")}
                      >
                        <Filter className="size-3" aria-hidden />
                        {t("admin.users.viewActivity")}
                      </Button>
                      <Button
                        variant={u.is_admin ? "outline" : "default"}
                        size="sm"
                        disabled={
                          (isSelf && u.is_admin) ||
                          (setRoleMut.isPending && setRoleMut.variables?.userId === u.id)
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleAdmin(u);
                        }}
                        className="h-7 gap-1.5 font-mono text-xs tracking-wider uppercase"
                        title={isSelf && u.is_admin ? t("admin.users.cannotRevokeSelf") : undefined}
                      >
                        {u.is_admin ? (
                          <>
                            <ShieldOff className="size-3" aria-hidden />
                            {t("admin.users.revoke")}
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="size-3" aria-hidden />
                            {t("admin.users.authorize")}
                          </>
                        )}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
      <PaginationBar
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        onChange={setPage}
        loading={isLoading}
      />
    </Panel>
  );
}
