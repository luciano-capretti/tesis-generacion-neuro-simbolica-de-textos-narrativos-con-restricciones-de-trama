import type { PointerEventHandler, Ref } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Textarea } from "@/components/primitives";
import { GenerationProgress } from "@/components/GenerationProgress";

// ─────────────────────────────────────────────────────────────────────────────
// STORY · MarkBubble
// ─────────────────────────────────────────────────────────────────────────────

// Panel flotante (o sidebar embebido) que aparece al subrayar texto en el
// visor de cuentos. Tiene dos modos:
//  - "mark": agregar/editar nota sobre la seleccion.
//  - "refine": pedir al LLM que reescriba el span con instrucciones libres.
export interface MarkBubbleState {
  start: number;
  end: number;
  x: number;
  y: number;
  note: string;
  panel: "mark" | "refine";
  refineInstructions: string;
}

export interface MarkBubbleProps {
  bubble: MarkBubbleState;
  draftText: string;
  generationId: string | undefined;
  refineBusy: boolean;
  // true durante la peticion y durante el cierre post-exito; deshabilita los
  // inputs. La barra de progreso usa solo `refineBusy`.
  refineLocked: boolean;
  bubbleRefineError: string | null;
  // `sidebar`: ancho de la columna de notas (padre `position: relative`).
  // `floating`: esquina superior derecha de la ventana.
  placement?: "floating" | "sidebar";
  onPointerDownContent: PointerEventHandler<HTMLDivElement>;
  onCancel: () => void;
  onConfirmMark: () => void;
  onOpenRefinePanel: () => void;
  onMarkNoteChange: (note: string) => void;
  onRefineInstructionsChange: (value: string) => void;
  onRefineBackToMarkPanel: () => void;
  onSubmitRefineFromBubble: () => void;
  // React 19: ref como prop comun, sin forwardRef.
  ref?: Ref<HTMLDivElement>;
}

export function MarkBubble({
  bubble,
  draftText,
  generationId,
  refineBusy,
  refineLocked,
  bubbleRefineError,
  onPointerDownContent,
  onCancel,
  onConfirmMark,
  onOpenRefinePanel,
  onMarkNoteChange,
  onRefineInstructionsChange,
  onRefineBackToMarkPanel,
  onSubmitRefineFromBubble,
  placement = "floating",
  ref,
}: MarkBubbleProps) {
  const { t } = useTranslation();
  const pad = 12;
  const panelMinH = bubble.panel === "refine" ? 320 : 260;
  const vh = typeof window !== "undefined" ? window.innerHeight : 640;
  const top = Math.min(Math.max(pad, bubble.y - 48), vh - panelMinH - pad);
  const wide = bubble.panel === "refine";
  const excerpt = draftText.slice(bubble.start, bubble.end);
  const isSidebar = placement === "sidebar";

  if (isSidebar) {
    return (
      <div className="pointer-events-none absolute top-0 right-0 left-0 z-[130] flex w-full min-w-0 justify-center px-1 pt-1">
        <Card
          ref={ref}
          elevation="floating"
          className="pointer-events-auto w-full max-w-[min(100%,19.25rem)] p-4"
          role="dialog"
          aria-modal="false"
          aria-labelledby={wide ? "mark-bubble-refine-title" : "mark-bubble-title"}
          onPointerDown={onPointerDownContent}
        >
          {bubble.panel === "refine" ? (
            <>
              <h3
                id="mark-bubble-refine-title"
                className="font-serif text-base leading-snug font-medium text-ink"
              >
                {t("myGen.refineDialogTitle")}
              </h3>
              <p className="mt-1 max-h-[min(8rem,30vh)] overflow-y-auto text-xs leading-relaxed break-words whitespace-pre-wrap text-ink-soft">
                {excerpt}
              </p>
              <Field.Root id="mark-bubble-refine-instructions" variant="inset" className="mt-3">
                <Field.Label>{t("myGen.refineInstructions")}</Field.Label>
                <Field.Control>
                  <Textarea
                    value={bubble.refineInstructions}
                    onChange={(e) => onRefineInstructionsChange(e.target.value)}
                    rows={5}
                    spellCheck={false}
                    disabled={refineLocked}
                    placeholder={t("myGen.refineInstructionsPh")}
                  />
                </Field.Control>
              </Field.Root>
              {bubbleRefineError ? (
                <p className="mt-2 text-xs font-medium text-danger" role="alert">
                  {bubbleRefineError}
                </p>
              ) : null}
              <GenerationProgress
                active={refineBusy}
                pace="refine"
                message={refineBusy ? t("myGen.refineWorking") : undefined}
                hint={refineBusy ? t("common.refineProgressLead") : undefined}
                dense
                className="mt-3"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="default"
                  className="px-3 py-2 text-xs"
                  disabled={refineLocked}
                  onClick={onRefineBackToMarkPanel}
                >
                  {t("myGen.refineBubbleBack")}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="default"
                  className="px-3 py-2 text-xs"
                  disabled={refineLocked || !bubble.refineInstructions.trim()}
                  onClick={() => void onSubmitRefineFromBubble()}
                >
                  {refineBusy ? t("myGen.refineWorking") : t("myGen.refineGenerate")}
                </Button>
              </div>
            </>
          ) : (
            <>
              <h3
                id="mark-bubble-title"
                className="font-serif text-base leading-snug font-medium text-ink"
              >
                {t("myGen.markBubbleTitle")}
              </h3>
              <p className="mt-1 max-h-[min(7rem,28vh)] overflow-y-auto text-xs leading-relaxed break-words whitespace-pre-wrap text-ink-soft">
                {excerpt}
              </p>
              <Field.Root id="mark-bubble-note" variant="inset" className="mt-2">
                <Field.Label>{t("myGen.dialogMarkNote")}</Field.Label>
                <Field.Control>
                  <Textarea
                    value={bubble.note}
                    onChange={(e) => onMarkNoteChange(e.target.value)}
                    rows={3}
                    placeholder={t("myGen.dialogMarkNotePh")}
                  />
                </Field.Control>
              </Field.Root>
              <div className="mt-3 flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="default"
                  className="w-full justify-center px-3 py-2 text-xs sm:w-auto"
                  onClick={onCancel}
                >
                  {t("myGen.dialogCancel")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="default"
                  className="w-full justify-center border border-line px-3 py-2 text-xs sm:w-auto sm:flex-1"
                  disabled={!generationId}
                  onClick={onOpenRefinePanel}
                >
                  {t("myGen.refineWithLlm")}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="default"
                  className="w-full justify-center px-3 py-2 text-xs sm:ml-auto sm:w-auto sm:flex-1"
                  onClick={onConfirmMark}
                >
                  {t("myGen.dialogSaveMark")}
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>
    );
  }

  return (
    <Card
      ref={ref}
      elevation="floating"
      className={`fixed z-[120] p-3 ${
        wide ? "w-[min(calc(100vw-24px),400px)]" : "w-[min(calc(100vw-24px),300px)]"
      }`}
      style={{ top, right: pad, left: "auto" }}
      role="dialog"
      aria-modal="false"
      aria-labelledby={wide ? "mark-bubble-refine-title" : "mark-bubble-title"}
      onPointerDown={onPointerDownContent}
    >
      {bubble.panel === "refine" ? (
        <>
          <h3
            id="mark-bubble-refine-title"
            className="font-serif text-base leading-snug font-medium text-ink"
          >
            {t("myGen.refineDialogTitle")}
          </h3>
          <p className="mt-1 max-h-16 overflow-y-auto text-xs leading-relaxed whitespace-pre-wrap text-ink-soft">
            {excerpt}
          </p>
          <Field.Root id="mark-bubble-refine-instructions" variant="inset" className="mt-3">
            <Field.Label>{t("myGen.refineInstructions")}</Field.Label>
            <Field.Control>
              <Textarea
                value={bubble.refineInstructions}
                onChange={(e) => onRefineInstructionsChange(e.target.value)}
                rows={4}
                spellCheck={false}
                disabled={refineLocked}
                placeholder={t("myGen.refineInstructionsPh")}
              />
            </Field.Control>
          </Field.Root>
          {bubbleRefineError ? (
            <p className="mt-2 text-xs font-medium text-danger" role="alert">
              {bubbleRefineError}
            </p>
          ) : null}
          <GenerationProgress
            active={refineBusy}
            pace="refine"
            message={refineBusy ? t("myGen.refineWorking") : undefined}
            hint={refineBusy ? t("common.refineProgressLead") : undefined}
            dense
            className="mt-3"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="default"
              className="px-3 py-2 text-xs"
              disabled={refineLocked}
              onClick={onRefineBackToMarkPanel}
            >
              {t("myGen.refineBubbleBack")}
            </Button>
            <Button
              type="button"
              variant="default"
              size="default"
              className="px-3 py-2 text-xs"
              disabled={refineLocked || !bubble.refineInstructions.trim()}
              onClick={() => void onSubmitRefineFromBubble()}
            >
              {refineBusy ? t("myGen.refineWorking") : t("myGen.refineGenerate")}
            </Button>
          </div>
        </>
      ) : (
        <>
          <h3
            id="mark-bubble-title"
            className="font-serif text-base leading-snug font-medium text-ink"
          >
            {t("myGen.markBubbleTitle")}
          </h3>
          <p className="mt-1 max-h-18 overflow-y-auto text-xs leading-relaxed whitespace-pre-wrap text-ink-soft">
            {excerpt}
          </p>
          <Field.Root id="mark-bubble-note" variant="inset" className="mt-2">
            <Field.Label>{t("myGen.dialogMarkNote")}</Field.Label>
            <Field.Control>
              <Textarea
                value={bubble.note}
                onChange={(e) => onMarkNoteChange(e.target.value)}
                rows={2}
                className="resize-none"
                placeholder={t("myGen.dialogMarkNotePh")}
              />
            </Field.Control>
          </Field.Root>
          <div className="mt-3 flex w-full flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="default"
              className="px-3 py-2 text-xs"
              onClick={onCancel}
            >
              {t("myGen.dialogCancel")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="default"
              className="border border-line px-3 py-2 text-xs"
              disabled={!generationId}
              onClick={onOpenRefinePanel}
            >
              {t("myGen.refineWithLlm")}
            </Button>
            <Button
              type="button"
              variant="default"
              size="default"
              className="px-3 py-2 text-xs sm:ml-auto"
              onClick={onConfirmMark}
            >
              {t("myGen.dialogSaveMark")}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
