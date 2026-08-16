import type { ReactNode, Ref } from "react";

import { EmptyState } from "./EmptyState";
import { StateIconError } from "./EmptyState/icons";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · ErrorState
// ─────────────────────────────────────────────────────────────────────────────

interface ErrorStateProps {
  title: ReactNode;
  description?: ReactNode;
  /** Acciones (ej. Reintentar / Ver detalle). */
  actions?: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}

// Estado de error: misma shell que EmptyState, con ícono triangular tintado
// en danger. role="alert" para que el SR lo anuncie como error.
export function ErrorState({ title, description, actions, className, ref }: ErrorStateProps) {
  return (
    <EmptyState.Root ref={ref} className={className} role="alert">
      <EmptyState.Icon className="border-danger/30 bg-danger/10 text-danger">
        {StateIconError}
      </EmptyState.Icon>
      <EmptyState.Title>{title}</EmptyState.Title>
      {description ? <EmptyState.Description>{description}</EmptyState.Description> : null}
      {actions ? <EmptyState.Actions>{actions}</EmptyState.Actions> : null}
    </EmptyState.Root>
  );
}
