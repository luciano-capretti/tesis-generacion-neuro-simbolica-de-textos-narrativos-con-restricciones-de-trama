import { use } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { ConfirmContext } from "./context";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · ConfirmDialog
// ─────────────────────────────────────────────────────────────────────────────

// Singleton montado por ConfirmProvider; cada useConfirm() reusa este mismo
// dialog cambiando state.options. Detalle interno: no exportar al consumer.
export function ConfirmDialog() {
  const ctx = use(ConfirmContext);
  const { t } = useTranslation();
  if (!ctx) return null;

  const { state, actions } = ctx;
  const options = state.options;

  return (
    <AlertDialog
      open={state.open}
      onOpenChange={(open) => {
        if (!open) actions.resolve(false);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{options?.title}</AlertDialogTitle>
          {options?.description ? (
            <AlertDialogDescription>{options.description}</AlertDialogDescription>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => actions.resolve(false)}>
            {options?.cancelLabel ?? t("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            className={cn(
              options?.variant === "danger"
                ? buttonVariants({ variant: "destructive" })
                : undefined,
            )}
            onClick={() => actions.resolve(true)}
          >
            {options?.confirmLabel ?? t("common.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
