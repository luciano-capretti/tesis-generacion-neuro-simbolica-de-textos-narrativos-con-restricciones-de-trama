import type { ReactNode } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · ConfirmDialog types
// ─────────────────────────────────────────────────────────────────────────────

export interface ConfirmOptions {
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "danger";
}

export interface ConfirmState {
  open: boolean;
  options: ConfirmOptions | null;
}

export interface ConfirmActions {
  request: (options: ConfirmOptions) => Promise<boolean>;
  resolve: (value: boolean) => void;
}

export interface ConfirmContextValue {
  state: ConfirmState;
  actions: ConfirmActions;
}
