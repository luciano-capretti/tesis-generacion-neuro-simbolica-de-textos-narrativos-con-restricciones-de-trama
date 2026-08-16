import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useFocusTrap } from "@/hooks/useFocusTrap";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · UnsavedChangesModal
// ─────────────────────────────────────────────────────────────────────────────

type UnsavedVariant = "neverSaved" | "sinceLastSave";

type Props = {
  open: boolean;
  variant: UnsavedVariant;
  onKeepEditing: () => void;
  onDiscard: () => void;
  /** Si se define, el modal muestra Guardar + Descartar. Sin él, Seguir editando + Descartar. */
  onSaveAndLeave?: () => void | Promise<void>;
  saveAndLeaveLoading?: boolean;
  saveAndLeaveDisabled?: boolean;
  /** Cantidad de saves encolados (persistencia optimista: se reintentan en background). */
  pendingSavesCount?: number;
  /** Si true, el navegador reporta `offline`; el modal lo aclara en el pie. */
  offline?: boolean;
};

/**
 * Modal de "cambios sin guardar". Implementado con `createPortal` manual (no Radix Dialog)
 * porque el Dialog de Radix deja siblings inert / scroll-lock colgado en MisGeneraciones,
 * trabando la pantalla sin mostrar contenido. Portal + divs posicionados evita eso.
 *
 * A11y:
 * - `role="dialog"` + `aria-modal="true"`.
 * - `aria-labelledby` apunta al título; `aria-describedby` apunta al body.
 * - Focus trap: Tab/Shift-Tab ciclan dentro del modal; Escape invoca keepEditing.
 * - Click en backdrop = keepEditing (cerrar el modal no descarta cambios).
 * - Devuelve el foco al elemento disparador al cerrar.
 */
export function UnsavedChangesModal({
  open,
  variant,
  onKeepEditing,
  onDiscard,
  onSaveAndLeave,
  saveAndLeaveLoading = false,
  saveAndLeaveDisabled = false,
  pendingSavesCount = 0,
  offline = false,
}: Props) {
  const { t } = useTranslation();
  const cardRef = useRef<HTMLDivElement>(null);

  /* Ref al callback para no tener que suscribir/desuscribir el listener de Escape en cada
     render cuando el padre pasa una función inline (advanced-event-handler-refs). */
  const onKeepEditingRef = useRef(onKeepEditing);
  useEffect(() => {
    onKeepEditingRef.current = onKeepEditing;
  }, [onKeepEditing]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onKeepEditingRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useFocusTrap(open, cardRef);

  if (!open) return null;

  const saveLeaveMode = Boolean(onSaveAndLeave);
  const title = saveLeaveMode
    ? t("unsavedChanges.titleLeave")
    : variant === "neverSaved"
      ? t("unsavedChanges.titleNeverSaved")
      : t("unsavedChanges.titleSinceSave");
  const body = saveLeaveMode
    ? t("unsavedChanges.bodySaveOrDiscard")
    : variant === "neverSaved"
      ? t("unsavedChanges.bodyNeverSaved")
      : t("unsavedChanges.bodySinceSave");

  return createPortal(
    <>
      {/* Backdrop: click cierra el modal (equivale a "seguir editando"). */}
      <div
        aria-hidden="true"
        onClick={() => onKeepEditingRef.current()}
        className="app-overlay-enter"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 200,
          background: "oklch(0.18 0.015 75 / 0.4)",
          backdropFilter: "blur(2px)",
        }}
      />
      {/* Card centrado con transform (styles inline para evitar conflictos de CSS). */}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="unsaved-dialog-title"
        aria-describedby="unsaved-dialog-body"
        tabIndex={-1}
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          zIndex: 201,
          width: "min(calc(100vw - 2rem), 28rem)",
          maxHeight: "min(calc(100dvh - 2rem), 32rem)",
          overflowY: "auto",
        }}
        className="app-modal-enter rounded-md border border-line bg-card p-6 shadow-modal outline-none"
      >
        <h2
          id="unsaved-dialog-title"
          className="font-serif text-xl leading-snug font-medium text-ink"
        >
          {title}
        </h2>
        <p id="unsaved-dialog-body" className="mt-3 text-sm leading-relaxed text-ink-soft">
          {body}
        </p>
        {pendingSavesCount > 0 ? (
          <p
            className="mt-3 rounded border border-line bg-bg-sunk px-3 py-2 text-xs leading-relaxed text-ink-soft"
            role="status"
            aria-live="polite"
          >
            <strong className="font-medium text-ink">
              {t("unsavedChanges.pendingCount", { count: pendingSavesCount })}
            </strong>{" "}
            {offline ? t("unsavedChanges.pendingOffline") : t("unsavedChanges.pendingRetrying")}
          </p>
        ) : null}
        {saveLeaveMode ? (
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="default"
              className="text-sm"
              disabled={saveAndLeaveLoading}
              onClick={onDiscard}
            >
              {t("unsavedChanges.discardOnly")}
            </Button>
            <Button
              type="button"
              variant="default"
              size="default"
              className="text-sm"
              disabled={saveAndLeaveDisabled || saveAndLeaveLoading}
              onClick={() => void onSaveAndLeave?.()}
              data-autofocus
            >
              {saveAndLeaveLoading
                ? t("unsavedChanges.savingLeave")
                : t("unsavedChanges.saveAndLeave")}
            </Button>
          </div>
        ) : (
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="default"
              className="text-sm"
              onClick={onKeepEditing}
              data-autofocus
            >
              {t("unsavedChanges.keepEditing")}
            </Button>
            <Button
              type="button"
              variant="default"
              size="default"
              className="text-sm"
              onClick={onDiscard}
            >
              {t("unsavedChanges.discard")}
            </Button>
          </div>
        )}
      </div>
    </>,
    document.body,
  );
}
