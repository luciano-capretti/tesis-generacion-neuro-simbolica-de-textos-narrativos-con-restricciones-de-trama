import { use } from "react";
import { ConfirmContext } from "./context";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · useConfirm
// ─────────────────────────────────────────────────────────────────────────────

export function useConfirm() {
  const ctx = use(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm debe usarse dentro de <ConfirmProvider>");
  }
  return ctx.actions.request;
}
