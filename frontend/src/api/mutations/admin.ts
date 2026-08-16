import { useMutation, useQueryClient, type UseMutationOptions } from "@tanstack/react-query";
import { qk } from "@/api/keys";
import { type ApiError, request } from "@/api/client";
import type {
  AdminSetRoleResponse,
  EvaluatorBalanceState,
  EvaluatorBalanceUpdate,
} from "@/types/api";

// ─────────────────────────────────────────────────────────────────────────────
// MUTATIONS · admin
// ─────────────────────────────────────────────────────────────────────────────

// Alias del payload del PUT (lo consume EvaluatorBalance/index.tsx).
export type EvaluatorBalanceUpdatePayload = EvaluatorBalanceUpdate;

function patchAdminUserRole(userId: string, isAdmin: boolean): Promise<AdminSetRoleResponse> {
  return request<AdminSetRoleResponse>(`/api/admin/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify({ is_admin: isAdmin }),
  });
}

function putEvaluatorBalance(
  body: EvaluatorBalanceUpdatePayload,
): Promise<EvaluatorBalanceState> {
  return request<EvaluatorBalanceState>("/api/admin/evaluator/balance", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

type SetRoleVars = { userId: string; isAdmin: boolean };

// `onSuccess` interno se compone con el del consumer (no se sobreescribe por
// spread). Ver nota en mutations/auth.ts.

// El generic `Ctx` permite que los consumers pasen un onMutate con tipo
// de contexto propio (snapshot para rollback, etc.) sin tener que castear.
export function useSetAdminUserRole<Ctx = unknown>(
  opts?: Partial<UseMutationOptions<AdminSetRoleResponse, ApiError, SetRoleVars, Ctx>>,
) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<AdminSetRoleResponse, ApiError, SetRoleVars, Ctx>({
    ...rest,
    mutationFn: ({ userId, isAdmin }) => patchAdminUserRole(userId, isAdmin),
    onSuccess: (...args) => {
      const [, vars] = args;
      qc.invalidateQueries({ queryKey: qk.admin.all() });
      qc.invalidateQueries({ queryKey: qk.admin.userSummary(vars.userId) });
      return userOnSuccess?.(...args);
    },
  });
}

export function useUpdateEvaluatorBalance<Ctx = unknown>(
  opts?: Partial<
    UseMutationOptions<EvaluatorBalanceState, ApiError, EvaluatorBalanceUpdatePayload, Ctx>
  >,
) {
  const qc = useQueryClient();
  const { onSuccess: userOnSuccess, ...rest } = opts ?? {};
  return useMutation<EvaluatorBalanceState, ApiError, EvaluatorBalanceUpdatePayload, Ctx>({
    ...rest,
    mutationFn: (payload) => putEvaluatorBalance(payload),
    onSuccess: (...args) => {
      // El PUT devuelve el estado fresco: lo sembramos en cache para evitar un
      // refetch redundante, y dejamos staleas las queries que cuentan story_pairs.
      qc.setQueryData(qk.admin.evaluatorBalance(), args[0]);
      return userOnSuccess?.(...args);
    },
  });
}
