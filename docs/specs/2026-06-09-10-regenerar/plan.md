# Plan · Rediseño v2 — Regenerar fragmento (pantalla 10)

Implementación del [spec](./spec.md). Dos bloques en `pages/MisGeneraciones/Detail.tsx`
(+ i18n). **Se reutiliza** la máquina de refine (`selectionBubble`, `refineState`,
`submitRefineFromBubble`, `applyRefinePreview`, `confirmSelectionBubble`, `patchLlmSuggestion`);
sólo cambia la UI. Verificación (tsc -b --force + build + stories + smoke docker light/dark +
smoke `/evaluacion`) al cierre de cada bloque.

> **Estado de partida (verificado).** El diff del Paso 2 **ya existe** inline (panel rojo `−` con
> `<del>` tachado + panel verde `+` con `<ins>`, vía `diffParts = diffWords(removed, proposed)`, +
> pill flotante Reject/Accept anclado a la divisoria). Falta **restilarlo** a los tints tenues y
> sumar **Reintentar**. El cambio grande es el **Paso 1**: panel con pestañas + marca in situ,
> reemplazando el `MarkBubble` flotante.

---

## Bloque A — Paso 1: panel con pestañas + pedido en el panel

### A1 · Estructura del panel: scorecard (fijo) + pestañas
- Nuevo estado `panelTab: "regenerar" | "notas" | "subrayados"` (default `"subrayados"`).
- En el `<aside>`: mantener el **scorecard arriba** (fijo). Debajo, una **barra de pestañas**
  (`role="tablist"`) Regenerar · Notas · Subrayados (mono uppercase, borde inferior accent en la
  activa, como `.sidepanel__tabs` del proto).
- **Notas** = la textarea de notas generales (mover el bloque actual a esta pestaña).
- **Subrayados** = la lista plana (fase 9) + su header (contador).
- Sólo se renderiza el contenido de la pestaña activa.

### A2 · Selección → marca in situ + pestaña Regenerar (sin popover)
- Al fijarse `selectionBubble` (selección de texto, mecanismo existente): **no** renderizar
  `MarkBubble`; en cambio `setPanelTab("regenerar")`.
- **Quitar el render del `MarkBubble`** del aside (el componente queda, sólo se desconecta acá).
- **Marca in situ (`.picked`)**: en las vistas **preview** y **book** (texto renderizado), resaltar
  el rango `selectionBubble.start..end` con `bg-[var(--accent-fog)]` + subrayado accent
  (`inset box-shadow`). Se inyecta como highlight temporal en el render (mapeando coords de
  `draftText` → body con el mismo `removed` que las marcas). En **edit** (textarea) no se inyecta —
  la selección nativa alcanza como cue; la pestaña Regenerar igual muestra la cita.

### A3 · Pestaña Regenerar
- Si **no** hay selección: hint "Seleccioná un pasaje para regenerarlo".
- Si hay selección:
  - eyebrow "Fragmento elegido" (dot accent) + **cita** `draftText.slice(start,end)` (italic, borde
    accent, fondo accent-fog);
  - label "¿Cómo querés mejorarlo? · opcional" + **textarea** (bind a
    `selectionBubble.refineInstructions`, vía `onRefineInstructionsChange` equivalente);
  - **"Generar propuesta"** (accent) → `submitRefineFromBubble()` (asegurar
    `selectionBubble.panel="refine"` al entrar a la pestaña);
  - **"Quitar selección"** (ghost) → `setSelectionBubble(null)` + volver a Subrayados;
  - **"Guardar como subrayado"** (secundario) → `confirmSelectionBubble()` (decisión §5.1);
  - hint mono "⌘⏎ generar · Esc cancelar";
  - **sin chips**.
  - Mostrar `GenerationProgress`/error igual que hoy mientras `refineBusy`.
- Atajos: ⌘⏎ dispara generar (si hay instrucción o permitido) · Esc limpia selección (ya hay un
  handler de Esc para refineState; sumar el de selección).

## Bloque B — Paso 2: diff en bloques (restyle)

Restilar el `refineState.mode==="preview"` (hoy en la columna de lectura) al look del prototipo:

- **Header** "Propuesta del modelo" + meta "N palabras Δ" (sale/entra, ya se puede contar de
  `diffParts`). (Sin el toggle de 3 modos — §5.3.)
- **Bloque "− Se elimina"**: tint **tenue** (`oklch(0.96 0.025 25)` claro / `oklch(0.28 0.05 25)`
  dark) + borde + label mono `text-[oklch(0.5 0.16 25)]` + texto tachado en `ink-mute`
  (reemplaza el fondo saturado actual).
- **Bloque "+ Texto nuevo"**: tint **tenue** (`oklch(0.95 0.05 150)` / `oklch(0.3 0.06 150)` dark) +
  borde + label mono verde + `<mark>` (`oklch(0.82 0.14 150/.5)`) en las palabras nuevas.
- **Toolbar flotante** anclado al **borde superior derecho del bloque verde** (`surface-raised`,
  borde, sombra, pill redondeado): **↻ Reintentar** · **✕ Descartar** · **✓ Aceptar cambio**
  (accent). Reemplaza la pill actual de 2 botones.
  - **Aceptar** → `applyRefinePreview()` (igual que hoy).
  - **Descartar** → `patchLlmSuggestion(...rejected)` + `setRefineState(null)` (igual que hoy).
  - **Reintentar** → reabrir el pedido con las mismas instrucciones (= el handler actual de
    "volver al pedido": set `selectionBubble` panel refine con `refineState.instructions` +
    `setRefineState(null)`, y `panelTab="regenerar"`), o re-submit directo. Default: volver al
    pedido (permite ajustar la instrucción antes de re-generar).
- Contexto antes/después: párrafos normales (ya está). Sin markdown crudo (ya cubierto por
  `previewPlainFromDraft`).
- Foot: resumen "sale N · entra N · el resto no cambia" (mono, con cuadraditos de color).

## i18n (es+en)
Reusar `myGen.refine*` existentes; agregar las que falten: pestañas (`tabRegenerar/tabNotas/
tabSubrayados`), "Fragmento elegido", "¿Cómo mejorarlo?/opcional", "Generar propuesta",
"Quitar selección", "Guardar como subrayado", hint de teclado, "Reintentar", "Propuesta del modelo",
labels del resumen.

## Orden de commits
1. **A** — `feat(design): pedido de regenerar en panel con pestañas (pantalla 10)`
2. **B** — `feat(design): diff en bloques del regenerar (pantalla 10)`

## Riesgos / mitigaciones
- **Coords de la marca in situ**: `selectionBubble.start/end` están en `draftText`; el render de
  preview usa body desplazado (`removed`). Reusar el mismo shift que las marcas para no desalinear.
- **No romper el accept/discard/retry**: sólo restilar el bloque del preview; no tocar
  `applyRefinePreview`/`patchLlmSuggestion`/el remapeo de marcas.
- **`/evaluacion`**: comparte `MarkBubble`; al desconectarlo de este detalle no se toca Evaluación.
  Smoke obligatorio de ambas.
- **Esc/atajos**: ya hay handler de Esc para `refineState`; coordinar con el de selección para no
  pisarse.
