import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useBlocker } from "react-router-dom";
import { useConfirm } from "@/components/primitives/ConfirmDialog";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useUnsavedChanges
// ─────────────────────────────────────────────────────────────────────────────

// Bloquea solo navegación router-level (no close-tab). Para casos ricos
// (save-and-leave, pendingSavesCount, offline) usar UnsavedChangesModal
// legacy. Requiere ConfirmProvider arriba.
export function useUnsavedChanges(dirty: boolean, description?: string) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const blocker = useBlocker(dirty);

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    confirm({
      title: t("unsavedChanges.title"),
      description: description ?? t("unsavedChanges.description"),
      confirmLabel: t("unsavedChanges.leave"),
      cancelLabel: t("unsavedChanges.keepEditing"),
      variant: "danger",
    }).then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm, description, t]);
}
