# Notas de implementación

Hallazgos y decisiones tomadas durante IMPLEMENT (no estaban en el spec original).

## A2 — Spinner: solo 4 usos, no 5

El audit listaba un 5º `animate-spin` en `admin/Dashboard/index.tsx`. Al inspeccionar, NO es el loader: es otro elemento animado (no usa la string `rounded-full border-2 border-line border-t-accent`). Se migraron exactamente las **4 copias byte-idénticas** (RequireAuth, RequireAdmin, Acceso, Evaluacion). El de admin/Dashboard queda fuera de scope (no es el mismo patrón).

**a11y**: el `<Spinner>` es **presentacional** (no fuerza `role`/`aria-label`), porque la a11y correcta depende del contexto del call-site:
- RequireAuth / RequireAdmin / Acceso: tienen un `<p>{t("common.loading")}</p>` adyacente → el spinner va `aria-hidden` (el texto anuncia; evita doble anuncio).
- Evaluacion: NO tiene texto adyacente → lleva `role="status"` + `aria-label={t("common.loading")}` para que el estado de carga no sea mudo. (Ajuste por review #2 del PR; el original era `aria-hidden` sin texto = mudo para lectores de pantalla.)

## A4 — Card elevation: UnsavedChangesModal NO se migró

El audit agrupaba 3 "cards flotantes" (MarkBubble ×2 + UnsavedChangesModal). Al ver el código son **dos elevaciones distintas**:

- **MarkBubble** (sidebar + floating): `rounded-lg` + `shadow-[0_12px_40px_oklch(0.2_0.02_75_/_0.18)]` → matchea exacto la variante `floating`. **Migrados** a `<Card elevation="floating">`.
- **UnsavedChangesModal**: `rounded-[12px]` + `shadow-[0_16px_48px_oklch(0.2_0.02_75_/_0.2)]` (sombra de modal, más alta y profunda). **NO matchea** `floating`.

Decisión: **NO migrar UnsavedChangesModal**. Tiene una elevación propia de "modal" con un único consumidor runtime → agregar una variante `modal` ahora sería premature abstraction ([[feedback-separate-responsibilities]]). Si aparece un 2º consumidor con esa sombra, se agrega `elevation="modal"` y se migra. Preserva el visual actual del modal ([[feedback-refactor-preserve-visual]]).

Resultado: la string `shadow-[0_12px_40px_oklch(0.2_0.02_75_/_0.18)]` queda como **single source** en `card.tsx` (variante `floating`); cero copias hand-rolled en consumidores.

## B2 — Alert: pendiente (commit 3)

Las 2 cajas `red-200` se migran a `<Alert variant="danger">` editorializado. Cambio de look intencional (de paleta cruda a token `danger`).
