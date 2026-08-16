# Plan: Cierre de carry-overs pendientes (batch mayo 2026)

Referencia: [`./spec.md`](./spec.md).

## Resumen ejecutivo

3 sub-PRs secuenciales sobre la rama umbrella `chore/carry-over-cleanup`. Orden: **A → B → C**, merge a umbrella entre cada uno.

```
chore/carry-over-cleanup (umbrella)
    │
    ├── chore/co-cleanup-docs       (PR-A: CO-16 + CO-11 + CO-15)
    ├── chore/co-cleanup-tests      (PR-B: CO-10 + CO-3)
    └── chore/co-cleanup-fe         (PR-C: CO-14 + CO-13)
```

## Por qué este orden

- **A primero** — es el de menor riesgo (docs + un Link + decisión binaria). Mergea rápido y libera momentum. Si algo sale mal, no bloquea nada.
- **B segundo** — totalmente independiente del FE; los tests de migrations pueden destapar problemas reales en algún `downgrade` (descubrimiento esperado, no bloqueante para PR-C).
- **C último** — el más invasivo. CO-13 toca 37 archivos de `ui/*`; cualquier regresión visual ahí impacta toda la app. Mejor que entre cuando A y B ya están consolidados en la umbrella para que el diff de C sea claramente "sólo refactor cosmético".

## Dependencias entre items

- **CO-11** (Link a `/admin/pairs`) → independiente; sólo necesita que las rutas existan (ya existen).
- **CO-15** (`BreadcrumbsAuto`) → independiente; decisión binaria post-grep.
- **CO-16** (DESIGN.md) → independiente; doc-only.
- **CO-10** (tests round-trip) → independiente; usa fixture existente.
- **CO-3** (tests Mode 4) → independiente; mockea LLM + juez.
- **CO-13** (ref-as-prop) → independiente; cosmético/typing.
- **CO-14** (Field.Error en Acceso) → independiente, pero **puede necesitar extender `Field`** primero si el visual de Acceso pide `helpPosition="right"`. Verificar en IMPLEMENT antes de migrar.

Ningún item depende de otro. La secuencia A → B → C es por **gestión de riesgo**, no por bloqueo técnico.

## Decisiones a tomar durante IMPLEMENT

### D1 — Diseño del Link a `/admin/pairs` (CO-11)

**Opciones:**

(a) **Tab nuevo en el header de `pages/admin/Dashboard.tsx`** — junto a los tabs Overview / Users / Stories. Coherente con el patrón actual del Admin.

(b) **MetricCard "X pairs evaluados" en el Overview tab** que linkea a `/admin/pairs`. Visual más rico pero requiere un fetch nuevo para el contador.

**Decisión preferida: (a)** — coste mínimo, visualmente coherente, llega al mismo destino. La MetricCard puede agregarse en un PR posterior si se decide.

### D2 — `BreadcrumbsAuto` borrar o mantener (CO-15)

**Procedimiento al arrancar PR-A:**

1. Grep en `frontend/src/` por `BreadcrumbsAuto` (importaciones + montaje JSX).
2. Si **0 consumers en runtime** (sólo el archivo en sí + su story): **borrar** el componente + su story + su test si lo hay. Cerrar CO-15 con "borrado por sin consumer; regla de feedback_keep_implemented_ui aplica: sin consumer post-PR FE-8 = drop".
3. Si **hay consumer en runtime**: mantener + actualizar `carry-over.md` con "consumer encontrado en X; CO-15 cerrado como falso positivo".

### D3 — `<Form>` shadcn con `useFormField` context (CO-13)

**Procedimiento:**

1. Migrar primero los archivos triviales (`button.tsx`, `input.tsx`, `label.tsx`, etc.) que son ref-as-prop directo.
2. Cuando lleguemos a `form.tsx` (que tiene compound + context), evaluar:
   - Si la migración a ref-as-prop preserva el context y la API pública sin tocar consumers → migrar.
   - Si rompe consumers → excluir `form.tsx` del barrido y documentarlo como sub-carry-over de CO-13 ("form.tsx queda en el patrón viejo hasta que shadcn actualice su template").
3. Después de cada batch de ~10 archivos: correr `npx tsc --noEmit` y `npx vitest run` para detectar regresiones inmediatamente.

### D4 — Necesitamos extender `Field` para CO-14?

**Procedimiento al arrancar PR-C:**

1. Leer `pages/Acceso.tsx` y los 5 bloques inline de error.
2. Leer el `Field` compound existente (`primitives/Field/*`).
3. Si el visual del legacy (help-a-la-derecha-del-label, `text-accent-ink` para errores) ya está soportado por el compound: migrar directo.
4. Si **no**: extender `Field.Label` con prop `helpRight?: ReactNode` o crear `Field.Help` con `position` variant. Decisión de diseño se valida en review del sub-PR antes de mergear.

## Riesgos y mitigaciones

| Riesgo | Probabilidad | Mitigación |
|--------|--------------|------------|
| CO-10 destapa un `downgrade` roto en alguna migration vieja | Media | Si pasa, **no** lo arreglamos en este batch — agregamos un nuevo carry-over `CO-25 — downgrade X roto` y marcamos el test como `pytest.xfail(strict=False)` con referencia. Mantiene el alcance acotado. |
| CO-3 revela que el código de Mode 4 no maneja un edge case (no son sólo tests, hay bug real) | Media-alta | Documentar el bug + fixearlo en el mismo PR-B (es backend defensivo y el fix natural emerge del test). Si el fix es no-trivial (>50 LOC), parar y discutir. |
| CO-13 rompe el visual de algún componente por diferencia sutil entre `forwardRef` y `ref-as-prop` (ej. perdida de `displayName` en DevTools) | Baja | Snapshot tests + smoke en docker. `displayName` se preserva con `Component.displayName = "X"` post-definición si hace falta. |
| CO-14 obliga a un rediseño del `Field` que afecta otros consumers | Baja | Si pasa, el cambio del primitive va en su propio mini-PR ANTES del migración de Acceso. No mezclar. |
| Conflictos al mergear umbrella → main porque main avanza entre tanto | Baja (main quieto) | Rebase de umbrella sobre main antes del PR final. |

## Verificación entre fases

Antes de mergear cada sub-PR a la umbrella:

**PR-A (docs + nav + decisiones)**
- `cd frontend && npx tsc --noEmit` clean.
- Smoke manual: `docker compose up` → navegar a `/admin` → ver el Link → click → llegar a `/admin/pairs`.
- `carry-over.md` muestra CO-11, CO-15, CO-16 marcados ✅.

**PR-B (backend tests)**
- `docker compose exec web pytest tests/unit/db/test_migrations_round_trip.py -v` → 2 tests verde.
- `docker compose exec web pytest tests/unit/stories/test_mode4_edge_cases.py -v` → 4 tests verde.
- `docker compose exec web pytest tests/unit/ -v` → full suite verde (no regresiones).
- `ruff check .` + `ruff format .` clean.
- `carry-over.md` muestra CO-3, CO-10 marcados ✅.

**PR-C (FE cleanup)**
- `cd frontend && npx tsc --noEmit` clean.
- `cd frontend && npx vitest run` clean.
- IDE no muestra warnings `@deprecated React.ElementRef` en los 37 archivos.
- Smoke manual: `/Acceso` (login + register), forzar errores de validación, verificar que el visual de los mensajes de error es idéntico al anterior.
- `carry-over.md` muestra CO-13, CO-14 marcados ✅.

**Umbrella → main (cierre final)**
- Todo lo anterior.
- `docs/specs/2026-05-19-carry-over-cleanup/{spec,plan,tasks}.md` versionados.
- `carry-over.md` con 7 items ✅ y CO-12 explícito como "diferido — Calendar disponible sin consumer".

## Estimaciones

| Sub-PR | Items                  | Tiempo estimado |
|--------|------------------------|-----------------|
| PR-A   | CO-16 + CO-11 + CO-15  | ~1 h            |
| PR-B   | CO-10 + CO-3           | ~3.5 h          |
| PR-C   | CO-14 + CO-13          | ~3 h            |
| **Total** |                     | **~7.5 h**      |

## Workflow de commits

Según `feedback_sdd_commit_strategy`: **1 commit inicial** con `spec.md + plan.md + tasks.md` juntos en la rama umbrella. Push + crear PR umbrella → `main` en draft, para que sea trackeable mientras los sub-PRs progresan.

Cada sub-PR (A/B/C):
- Branch desde la umbrella actualizada.
- Commits granulares por item (CO-X por commit cuando sea natural).
- PR apunta a `chore/carry-over-cleanup`, no a `main`.
- Antes de mergear: pedir OK explícito (regla `feedback_merge_authorization`).
