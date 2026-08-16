# Tasks: Rediseño v2 · Home "pliego editorial"

> Fase TASKS del SDD. Spec: [`./spec.md`](./spec.md) · Plan: [`./plan.md`](./plan.md).
> Cada tarea: Acceptance (qué debe ser verdad) · Verify (cómo se confirma) · Files (qué toca).
> Orden = dependencias. Cada **Fase** cierra con commit + push (+ checkpoint visual donde
> indica el plan). El paquete SDD (spec+plan+tasks) + `13-Home.html` ya van en el commit
> inicial del PR.

---

## Fase A — Backend: extender `MyStatsResponse`

- [ ] **A1 · Schema: campos nuevos**
  - Acceptance: `MyStatsResponse` expone `top_mode_count: int`, `weekly_delta: int`,
    `sparkline: list[StatsSparkPoint]` (con `StatsSparkPoint{day: date, count: int}`), todos
    required (sin default), consistente con la convención del schema actual.
  - Verify: `python -m py_compile src/domains/stories/schemas.py`.
  - Files: `src/domains/stories/schemas.py`.

- [ ] **A2 · Cómputo en `my_stats`**
  - Acceptance: `top_mode_count` = count del modo top (0 si no hay); `weekly_delta` =
    generaciones con `created_at >= today-7d` (no soft-deleted); `sparkline` = serie densa de
    los últimos 14 días (rellena ceros) ordenada ascendente. Reusa el patrón `func.date()` +
    `date.today()` ya usado para la racha.
  - Verify: levantar back y `GET /api/my/stats` devuelve los 3 campos con shape correcto.
  - Files: `src/api/routers/story.py`.

- [ ] **A3 · Test del endpoint/stats**
  - Acceptance: `test_my_stats.py` cubre: shape completo del response; `top_mode_count`
    correcto; `weekly_delta` (corridas dentro vs fuera de 7 días); `sparkline` densa con ceros
    y largo 14; ignora soft-deleted; empty-state (0 cuentos → contadores 0, sparkline en ceros,
    `top_mode`=null/`top_mode_count`=0).
  - Verify: `docker compose exec web pytest tests/unit/stories/test_my_stats.py -v` verde.
  - Files: `tests/unit/stories/test_my_stats.py` (nuevo).

- [ ] **A4 · Regen de tipos del frontend**
  - Acceptance: `frontend/src/types/api.gen.ts` refleja los campos nuevos (`top_mode_count`,
    `weekly_delta`, `sparkline`, `StatsSparkPoint`). Si hay script de gen en el repo, se usa;
    si no, se edita a mano replicando el patrón y se nota en `notas.md`.
  - Verify: `cd frontend && pnpm exec tsc -b --force` exit 0.
  - Files: `frontend/src/types/api.gen.ts` (regen).

- [ ] **A-cierre** · ruff check+format sobre los .py tocados · commit + push.

---

## Fase B — Cimientos: i18n + bloque CSS HOME v2

- [ ] **B1 · Claves i18n `home.*`**
  - Acceptance: claves nuevas/ajustadas (es+en) para folios (`§01…§04` + rótulos), bitácora
    (labels KPIs, delta `+N esta semana`, modo top, racha vacía, sello promedio + nº evals),
    biblioteca (título/lede/2 links + nombres de lomos), colofón, seclink "ver ejemplo".
    Se reusan las vigentes de hero/flows/pipeline/preview. Paridad es↔en exacta.
  - Verify: script de i18n parity = 0 mismatches (node flatten-diff es↔en).
  - Files: `frontend/src/locales/es.json`, `frontend/src/locales/en.json`.

- [ ] **B2 · Bloque CSS HOME v2 en `index.css`**
  - Acceptance: utilidades no-Tailwind del prototipo presentes con variantes light/dark donde
    aplica: highlight título (`.hl::after` con `accent-soft`), cinta/sello del specimen +
    rotación, drop cap del excerpt, sello circular de promedio, escena de biblioteca
    (lámpara/pila/estante/base/sombra). Sparkline puede ir inline SVG en el componente. Usa
    tokens existentes, sin px arbitrarios sobre texto legible.
  - Verify: `tsc -b` · stories existentes verdes · inspección visual en checkpoint posterior.
  - Files: `frontend/src/index.css`.

- [ ] **B-cierre** · commit + push.

---

## Fase C — `§01` Hero + `FlowCard` (CTA fundido)

- [ ] **C1 · `FlowCard` re-skin con CTA fundido**
  - Acceptance: card seleccionada despliega la barra CTA inferior (`Button` primitive, borde-top,
    fondo accent) en vez de solo la flecha; no-seleccionada muestra la flecha animada.
    `role=radio`/`aria-checked`, `onSelect`/`onHover` (preload), `type="button"` preservados.
  - Verify: story `FlowCard` (selected + unselected) verde · `tsc -b`.
  - Files: `frontend/src/components/FlowCard.tsx`, `frontend/src/components/FlowCard.stories.tsx`.

- [ ] **C2 · Hero del pliego en `Home.tsx`**
  - Acceptance: hero asimétrico con folio `§01`, título con `.hl` highlight + `em`, lede,
    radiogroup de flujos (navega a `/requerimiento` con `state.flow` + preload), seclink "ver
    ejemplo". **Sin** tira de atajos. Specimen queda en la columna aside (se re-skinnea en D).
  - Verify: checkpoint visual (`docker compose up --build -d`) — hero fiel light/dark ·
    selección de flujo navega · `tsc -b`.
  - Files: `frontend/src/pages/Home.tsx`.

- [ ] **C-cierre** · commit + push + checkpoint visual.

---

## Fase D — `§01` Specimen (`PreviewCard` → recorte con cinta)

- [ ] **D1 · `PreviewCard` re-skin**
  - Acceptance: wrapper `.spec2` con `rotate(.4deg)`, cinta + sello "Ejemplo de salida", head
    mono, drop cap en el excerpt, rúbrica (barras segmentadas `.trk` o `Meter` re-skinneado —
    se elige en implementación), foot con score grande. **Una sola marginalia** (`notes[0]` o
    prop dedicado) en vez de 3 post-its. Datos reales del preview preservados; decorativo en
    `aria-hidden`.
  - Verify: story `PreviewCard` (cinta + marginalia única) verde · `tsc -b`.
  - Files: `frontend/src/components/PreviewCard.tsx`, `frontend/src/components/PreviewCard.stories.tsx`.

- [ ] **D2 · Wiring del specimen en `Home.tsx`**
  - Acceptance: `Home.tsx` pasa a `PreviewCard` los props acordes (criterios reales, una nota);
    el aside conserva sticky/posición del pliego.
  - Verify: `tsc -b` · inspección visual en checkpoint G.
  - Files: `frontend/src/pages/Home.tsx`.

- [ ] **D-cierre** · commit + push.

---

## Fase E — `§02` Bitácora (`HomeBitacora`, reemplaza `HomeStats`)

- [ ] **E1 · Componente `HomeBitacora`**
  - Acceptance: nuevo componente con folio `§02`, grilla bitácora: cuentos + **sparkline** SVG
    (de `stats.sparkline`) + delta (`weekly_delta`), palabras, modo top + **count**
    (`top_mode_count`), racha (link "empezá una hoy" si 0), **sello circular** de promedio
    (`human_eval_avg` + `human_eval_count`). Condicional idéntica a `HomeStats` (no render si 0
    cuentos / error). Loading con skeletons. Degrada con gracia si `sparkline` es todo ceros
    (omite el trazo). i18n.
  - Verify: stories `HomeBitacora` (loading / con datos / sparkline vacío / racha 0 / empty→null)
    verdes · `tsc -b`.
  - Files: `frontend/src/components/home/HomeBitacora.tsx` (nuevo),
    `frontend/src/components/home/HomeBitacora.stories.tsx` (nuevo).

- [ ] **E2 · Re-apuntar `Home.tsx` a `HomeBitacora`**
  - Acceptance: `Home.tsx` renderiza `<HomeBitacora />` en lugar de `<HomeStats />`.
  - Verify: checkpoint visual con datos reales (usuario con cuentos) · empty-state sin bitácora
    · `tsc -b`.
  - Files: `frontend/src/pages/Home.tsx`.

- [ ] **E-cierre** · commit + push + checkpoint visual.

---

## Fase F — `§03` Biblioteca (`HomeLibrary`, reemplaza los 2 fillers)

- [ ] **F1 · Componente `HomeLibrary`**
  - Acceptance: nuevo componente con bloque de texto (folio `§03`, título, lede, 2 seclinks a
    `/mis-generaciones`) + escena única `.scene` (`DeskLamp` reusado + pila `.stack` + estante
    `.shelf2` + base + sombra). Lomos con seeds module-scope + labels i18n. Escena
    `aria-hidden`. Responsive: a ≤1000px colapsa a 1 columna.
  - Verify: story `HomeLibrary` verde · links navegan · `tsc -b`.
  - Files: `frontend/src/components/home/HomeLibrary.tsx` (nuevo),
    `frontend/src/components/home/HomeLibrary.stories.tsx` (nuevo).

- [ ] **F2 · Re-apuntar `Home.tsx` a `HomeLibrary`**
  - Acceptance: `Home.tsx` renderiza `<HomeLibrary />` en lugar de la `<section>` con
    `HomeFillerA`/`HomeFillerB`.
  - Verify: `tsc -b` · inspección visual en checkpoint G.
  - Files: `frontend/src/pages/Home.tsx`.

- [ ] **F-cierre** · commit + push.

---

## Fase G — `§04` Pipeline + colofón + cleanup + verificación final

- [ ] **G1 · Pipeline `§04` + colofón**
  - Acceptance: sección pipeline con folio `§04`, 3 pasos + flechas manuscritas
    (`PipelineArrowHorizontal` reusada/re-skin), y colofón final ("fin del pliego · MMXXVI")
    con i18n. Pliego completo ensamblado (hero → bitácora → biblioteca → pipeline → colofón).
  - Verify: checkpoint visual · `tsc -b`.
  - Files: `frontend/src/pages/Home.tsx`.

- [ ] **G2 · Borrado de componentes viejos**
  - Acceptance: eliminados `HomeStats.tsx`, `HomeFillers.tsx` y sus `*.stories.tsx`; sin
    imports colgando. `DeskLamp` se conserva (lo usa `HomeLibrary`). Claves i18n que queden
    100% huérfanas se limpian.
  - Verify: `tsc -b --force` exit 0 (detecta imports rotos) · grep sin referencias a los
    borrados.
  - Files: borrar `frontend/src/components/home/HomeStats.tsx`,
    `frontend/src/components/home/HomeFillers.tsx` (+ sus stories si existen).

- [ ] **G3 · Verificación final completa**
  - Acceptance: todos los criterios de éxito del spec se cumplen.
  - Verify: `cd frontend && pnpm exec tsc -b --force` exit 0 · `pnpm exec vitest run
    --project=storybook` verde · i18n parity 0 · `docker compose exec web pytest
    tests/unit/stories/test_my_stats.py -v` · `docker compose up --build -d` + health 200 ·
    **smoke Playwright** logueado: hero + CTA fundido navega, specimen con cinta, bitácora con
    datos reales, biblioteca, pipeline, colofón, dark mode, responsive ≤1000px, empty-state
    (usuario nuevo) sin bitácora.
  - Files: —

- [ ] **G-cierre** · commit + push final.

---

## Resumen de archivos tocados

**Backend:** `src/domains/stories/schemas.py`, `src/api/routers/story.py`,
`tests/unit/stories/test_my_stats.py` (nuevo).

**Frontend:** `src/pages/Home.tsx`, `src/components/FlowCard.tsx` (+story),
`src/components/PreviewCard.tsx` (+story), `src/components/home/HomeBitacora.tsx` (nuevo +story),
`src/components/home/HomeLibrary.tsx` (nuevo +story), `src/index.css`,
`src/locales/{es,en}.json`, `src/types/api.gen.ts` (regen).
**Borrados:** `src/components/home/HomeStats.tsx`, `src/components/home/HomeFillers.tsx` (+stories).

**Docs/handoff:** `docs/specs/2026-06-10-13-home/{spec,plan,tasks}.md`,
`audit/design_handoff_tesis/prototipos/13-Home.html`.
