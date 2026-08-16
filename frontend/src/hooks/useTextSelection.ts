import { useEffect, useRef, type RefObject } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useTextSelection
// ─────────────────────────────────────────────────────────────────────────────

export interface SelectionResult {
  start: number;
  end: number;
  text: string;
  rect: DOMRect;
}

export interface UseTextSelectionOpts {
  // Solo escucha cuando true. Util para condicionar a `storyView === "preview"`.
  enabled: boolean;
  // Container donde la seleccion es valida. Si el rango sale de aca, se ignora.
  containerRef: RefObject<HTMLElement | null>;
  // Refs cuyo contenido NO debe disparar nueva seleccion (ej. aside, bubble).
  excludeRefs?: Array<RefObject<HTMLElement | null>>;
  onSelect: (sel: SelectionResult) => void;
}

// Offset absoluto en chars desde el inicio de `container` hasta (target,
// targetOffset). Aguanta nodos intercalados (mark, span) porque usa Range
// sobre el subarbol completo.
export function offsetWithin(container: Node, target: Node, targetOffset: number): number {
  const r = document.createRange();
  r.selectNodeContents(container);
  r.setEnd(target, targetOffset);
  return r.toString().length;
}

// Encapsula el patron de "subrayar en el visor del cuento abre una burbuja":
// listener de mouseup global, setTimeout 0 para que la seleccion se asiente,
// validacion de que el rango este dentro del container y calculo de offsets +
// posicion en pantalla.
//
// `onSelect` y `excludeRefs` se acceden via ref latente: el consumer puede
// pasar callbacks/arrays nuevos en cada render sin que el listener global se
// reinstale. Solo `enabled` y `containerRef` viven en el dep array del effect.
// Tambien limpiamos el setTimeout pendiente en el unmount para no disparar
// `onSelect` sobre un componente desmontado.
export function useTextSelection({
  enabled,
  containerRef,
  excludeRefs = [],
  onSelect,
}: UseTextSelectionOpts) {
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const excludeRefsRef = useRef(excludeRefs);
  excludeRefsRef.current = excludeRefs;

  useEffect(() => {
    if (!enabled) return;
    let pendingTimer: number | null = null;
    const onMouseUp = (e: MouseEvent) => {
      for (const excl of excludeRefsRef.current) {
        if (excl.current?.contains(e.target as Node | null)) return;
      }
      pendingTimer = window.setTimeout(() => {
        pendingTimer = null;
        const container = containerRef.current;
        if (!container) return;
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
        const range = sel.getRangeAt(0);
        if (
          !container.contains(range.startContainer) ||
          !container.contains(range.endContainer)
        ) {
          return;
        }
        const start = offsetWithin(container, range.startContainer, range.startOffset);
        const end = offsetWithin(container, range.endContainer, range.endOffset);
        if (end <= start) return;
        onSelectRef.current({
          start,
          end,
          text: sel.toString(),
          rect: range.getBoundingClientRect(),
        });
      }, 0);
    };
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("mouseup", onMouseUp);
      if (pendingTimer != null) window.clearTimeout(pendingTimer);
    };
  }, [enabled, containerRef]);
}
