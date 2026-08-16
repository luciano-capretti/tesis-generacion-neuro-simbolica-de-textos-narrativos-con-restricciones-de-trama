# Plan: Rediseño v2 · Home "pliego editorial"

> Fase PLAN del SDD. Spec: [`./spec.md`](./spec.md) · Tasks: [`./tasks.md`](./tasks.md).
> Handoff: `audit/design_handoff_tesis/prototipos/13-Home.html`.

## Enfoque general

Implementación incremental por fases, cada una = commit + push + checkpoint visual
(`docker compose up --build -d`). Se arranca por el **backend** (los datos que la bitácora
consume) para que el frontend ya pueda renderizar contra datos reales; después el CSS base e
i18n (cimientos compartidos), y recién ahí cada sección del pliego de arriba hacia abajo.

Orden por dependencias:

```
A backend (stats)  ─┐
B i18n + CSS base  ─┼─→ C hero+flowcard ─→ D specimen ─→ E bitácora ─→ F biblioteca ─→ G pipeline+colofón+wiring+cleanup
                    │         (consumen tokens/CSS de B)        (consume datos de A)
```

A y B no dependen entre sí (se pueden hacer en cualquier orden), pero ambas deben estar antes
de C–G. E depende de A (datos reales). G integra todo en `Home.tsx`, borra los componentes
viejos y corre la verificación final.

## Hallazgos del backend (grounding de la Fase A)

`GET /api/my/stats` (`src/api/routers/story.py:237`) ya computa casi todo:

- `top_mode_row` (`story.py:292`) **ya trae el count** en `top_mode_row[1]` — solo falta
  exponerlo (`top_mode_count`).
- `days_with_gens` (`story.py:311`) ya es un set de días con generaciones; el **sparkline** y
  el **delta semanal** se derivan agrupando `func.date(created_at)` con `count` (una query
  nueva, o reusar `day_rows` ampliándola a `(día, count)`).
- Schema en `src/domains/stories/schemas.py:317` (`MyStatsResponse` + `StatsTotals`).
- **No hay test** de `my_stats` hoy (`tests/unit/stories/` no lo cubre) → se agrega
  `test_my_stats.py` nuevo. Factory disponible: `story_generation_factory(user_id, mode_id,
  source, created_at, deleted_at, ...)`.

### Forma de los campos nuevos (Fase A)

```python
class StatsSparkPoint(BaseModel):
    day: date          # YYYY-MM-DD
    count: int         # generaciones ese día

class MyStatsResponse(BaseModel):
    totals: StatsTotals
    top_mode: str | None
    top_mode_count: int          # NUEVO — conteo del modo top (0 si no hay)
    current_streak: int
    weekly_delta: int            # NUEVO — generaciones en los últimos 7 días
    sparkline: list[StatsSparkPoint]  # NUEVO — últimos N días (N=14), incluye ceros
    human_eval_avg: float | None
    human_eval_count: int
```

- `sparkline`: serie densa de los últimos 14 días (rellena días sin corridas con `count=0`)
  para que el SVG sea estable. Si `generations == 0` igual va array (vacío de señal); el
  frontend decide si dibujar.
- `weekly_delta`: generaciones con `created_at >= today-7d`. Es el "+N esta semana".
- Todos los campos **siempre presentes** (sin default) — consistente con la convención del
  schema actual (líneas 318-319).

## Fases

### Fase A — Backend: extender `MyStatsResponse`

- Agregar `StatsSparkPoint` + 3 campos a `MyStatsResponse` (`schemas.py`).
- En `my_stats` (`story.py`): exponer `top_mode_count`; computar `weekly_delta` y `sparkline`
  (densa, 14 días) reusando el patrón `func.date(created_at)`.
- Regenerar tipos del frontend (`frontend/src/types/api.gen.ts`) — el comando del repo que
  genera el OpenAPI client (verificar en package.json / scripts).
- **Test nuevo** `tests/unit/stories/test_my_stats.py`: shape del response, `top_mode_count`
  correcto, `weekly_delta` (corridas dentro/fuera de 7 días), `sparkline` densa con ceros,
  ignora soft-deleted, empty-state (0 cuentos → arrays/contadores en 0).
- **Verify:** `pytest tests/unit/stories/test_my_stats.py -v` verde · `ruff check`/`format`
  sobre los .py tocados · `tsc -b` con los tipos regenerados.

### Fase B — Cimientos: i18n + bloque CSS HOME v2

- **i18n** (`locales/{es,en}.json`, namespace `home.*`): claves de folios (`§01…§04`),
  bitácora (labels KPIs, delta, sello promedio, racha vacía), biblioteca (título/lede/links +
  nombres de lomos), colofón, seclink "ver ejemplo". Reusar las existentes de hero/flows/
  pipeline/preview que sigan vigentes. Paridad es↔en.
- **CSS** (`frontend/src/index.css`, bloque HOME): utilidades que no se expresan en Tailwind —
  highlight del título (`.hl::after`), cinta/sello del specimen, rotaciones, drop cap del
  excerpt, **sparkline** (o se hace inline SVG en el componente), **sello circular** de
  promedio, **escena de biblioteca** (lámpara + pila + estante + base + sombra), flechas del
  pipeline (ya existen como SVG inline). Variantes light/dark donde el prototipo las define.
- **Verify:** i18n parity 0 mismatches · `tsc -b` · stories existentes verdes.

### Fase C — `§01` Hero + `FlowCard` (CTA fundido)

- `Home.tsx` hero: folio de sección (`§01 · Número …`), título con `.hl` highlight, lede,
  radiogroup de flujos, seclink "ver ejemplo de salida". **Sin** tira de atajos (decisión 3).
- `FlowCard.tsx`: re-skin a `.flc` — card seleccionada despliega la **barra CTA fundida**
  (`.flc__cta`, borde-top, fondo `accent-fog`, botón `Button` primitive) en vez de solo la
  flecha; no-seleccionada muestra la flecha animada. Preservar `role=radio`/`aria-checked`,
  `onSelect`/`onHover` (`preloadRoute`), navegación con `state.flow`. Actualizar story.
- **Verify:** story `FlowCard` (selected con CTA) verde · navegación + preload intactos ·
  `tsc -b`.

### Fase D — `§01` Specimen (`PreviewCard` → recorte con cinta)

- `PreviewCard.tsx`: re-skin a `.spec2` — wrapper con `rotate(.4deg)`, **cinta** (`::tape`),
  **sello** "Ejemplo de salida", head mono, drop cap en el excerpt, rúbrica como **barras
  segmentadas** (`.trk` de 10 celdas con la pico en accent) o se mantiene `Meter` re-skinneado,
  foot con score grande. **Marginalia única** (`.margnote`) en vez de los 3 post-its: el prop
  `notes` pasa a una sola nota destacada (o se toma `notes[0]`). Preservar datos reales del
  preview (criterios, promedio, `aria-hidden` en lo decorativo). Actualizar story.
- **Decisión de implementación:** evaluar barras `.trk` vs `Meter` existente — preferir reusar
  `Meter` si el look se logra con variante; si no, barras segmentadas en CSS. (Se resuelve en
  TASKS / implementación, no bloquea el plan.)
- **Verify:** story `PreviewCard` (con cinta + marginalia única) verde · `tsc -b`.

### Fase E — `§02` Bitácora (`HomeBitacora`, reemplaza `HomeStats`)

- Nuevo `components/home/HomeBitacora.tsx` (basado en `HomeStats`): grilla bitácora con
  folio `§02`, KPIs (cuentos + **sparkline** SVG + delta, palabras, **modo top · count**,
  racha como link si 0) y **sello circular** de promedio (Lector: `human_eval_avg` +
  `human_eval_count`). Condicional igual que hoy (no render si 0 cuentos / error). Loading
  con skeletons. Consume los campos nuevos de Fase A.
- Story `HomeBitacora`: estados loading / con datos / sin sparkline (degradación) / racha 0.
- **No** se borra `HomeStats` todavía (se hace en Fase G junto con el wiring) para no dejar el
  build roto entre fases — o se borra acá si `Home.tsx` ya apunta al nuevo. Se decide en TASKS.
- **Verify:** stories `HomeBitacora` verdes · empty-state (no render) · `tsc -b`.

### Fase F — `§03` Biblioteca (`HomeLibrary`, reemplaza los 2 fillers)

- Nuevo `components/home/HomeLibrary.tsx`: bloque de texto (folio `§03`, título, lede, 2
  seclinks a `/mis-generaciones`) + **escena única** (`.scene`): `DeskLamp` (reusado) + pila
  de lomos (`.stack`) + estante (`.shelf2`) + base + sombra. Datos de lomos: nombres i18n /
  seeds module-scope (como hoy en `HomeFillers`). `aria-hidden` en la escena.
- Story `HomeLibrary`.
- **Verify:** story `HomeLibrary` verde · links navegan · `tsc -b`.

### Fase G — `§04` Pipeline + colofón + wiring + cleanup + verificación final

- `Home.tsx`: ensamblar el pliego completo (hero → bitácora → biblioteca → pipeline →
  colofón). Pipeline `§04` con folio + flechas (reusar `PipelineArrowHorizontal`/re-skin).
  Colofón final ("fin del pliego · MMXXVI").
- **Borrar** `HomeStats.tsx`, `HomeFillers.tsx` y sus `*.stories.tsx` (decisión 2); verificar
  que no queden imports colgando. `DeskLamp` se conserva (lo usa `HomeLibrary`).
- **Verificación final:** `tsc -b --force` exit 0 · `vitest run --project=storybook` verde ·
  i18n parity 0 · `pytest tests/unit/stories/test_my_stats.py` · `docker compose up --build -d`
  + health 200 · **smoke Playwright** logueado (hero + CTA fundido navega, specimen, bitácora
  con datos reales, biblioteca, pipeline, colofón, dark mode, responsive ≤1000px, empty-state
  sin bitácora).

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Regen de `api.gen.ts` desincronizado con el back | Correr el script de gen del repo tras Fase A; si no existe, editar `api.gen.ts` a mano replicando el patrón y dejar nota en `notas.md`. |
| `weekly_delta`/`sparkline` con timezones (created_at UTC vs `date.today()`) | Reusar exactamente el patrón `func.date()` + `date.today()` ya usado para la racha; documentar el supuesto (día server-local) en el test. |
| Sparkline ilegible con pocos datos | Serie densa de 14 días con ceros; si toda la serie es 0, el frontend omite el trazo (degradación), no inventa. |
| Romper el empty-state al mover stats a bitácora | Preservar la condición de no-render (0 cuentos / error) idéntica a `HomeStats`; cubrir con story. |
| Borrar `HomeStats`/`HomeFillers` rompe imports | Hacer el borrado en Fase G, después de re-apuntar `Home.tsx`; `tsc -b` detecta imports colgando. |
| Perder funcionalidad (preload, state.flow, links) | Checklist de "Siempre" del spec en cada checkpoint; smoke final verifica navegación + preload. |
| CSS de la escena pesado/no-tokenizado | Usar tokens existentes; el CSS complejo va al bloque HOME de `index.css` con variantes dark, no inline arbitrario. |

## Checkpoints de verificación entre fases

Cada fase cierra con: `tsc -b --force` limpio + stories afectadas verdes (+ pytest en Fase A)
+ commit + push. El checkpoint visual (`docker compose up --build -d`) se hace al menos en C
(hero), E (bitácora con datos) y G (final). i18n parity se valida en B y G.
