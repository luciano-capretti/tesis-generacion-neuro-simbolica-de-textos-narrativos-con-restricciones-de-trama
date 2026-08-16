import type { ReactNode, Ref } from "react";

import { EmptyState } from "./EmptyState";
import { Spinner } from "./Spinner";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · LoadingState
// ─────────────────────────────────────────────────────────────────────────────

interface LoadingStateProps {
  title: ReactNode;
  /** Descripción / fases ("Armando schema → generando texto → evaluando"). */
  children?: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}

// Estado de carga: el contenedor es live region (role="status" + aria-live) para
// que el SR anuncie el título al aparecer; aria-busy marca la carga en curso. El
// spinner es decorativo (aria-hidden).
export function LoadingState({ title, children, className, ref }: LoadingStateProps) {
  return (
    <EmptyState.Root
      ref={ref}
      className={className}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <Spinner size="lg" aria-hidden />
      <EmptyState.Title>{title}</EmptyState.Title>
      {children ? <EmptyState.Description>{children}</EmptyState.Description> : null}
    </EmptyState.Root>
  );
}
