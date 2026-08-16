# Plan: Rediseño v2 de Admin

> Fase PLAN del workflow `spec-driven-development`. Implementa
> [`./spec.md`](./spec.md). Rama `feat/rediseno-v2/05-admin`.

## Estrategia general

5 sub-fases con checkpoint de verificación entre cada una. El orden agrupa el
trabajo por **pantalla** (no por capa) para no tocar el mismo archivo dos veces:
cuando una pantalla se migra a tokens v2, se le aplican en la misma pasada sus
arreglos del handoff y su feature funcional (si tiene una).

- **A — Nav cuadrado** (capa 1). Lo más visible y lo que pediste primero.
- **B — Dashboard: migración + handoff** (capas 2+3). El grueso.
- **C — Dashboard: features funcionales** (capa 4: 4.3 + 4.1). Backend-first.
- **D — Sub-páginas standalone** (capa 2 resto + 4.2 en PairDetail).
- **E — Limpieza de alias legacy + i18n + smoke final**.

**Paralelizable:** el backend de la capa 4 (C y la parte server de D-4.2) es
independiente del trabajo visual A/B/D — si hiciera falta, se podría adelantar.
Lo dejamos en el orden de arriba para que cada feature caiga sobre su pantalla ya
migrada.

**Hallazgos de exploración que fijan el plan:**
- El nav usa el primitive compartido `Tabs` (`ui/tabs.tsx`, `rounded-full`). **No
  se modifica el primitive** (lo comparten otras pantallas) → se cuadra por
  className en la instancia, y si la sobre-escritura de `rounded-full` queda
  frágil, se hace un nav dedicado (decisión dentro de Fase A).
- `temperature` vive en `story_generations`; `interleaving_strategy` vive en la
  satélite `story_generation_prompts` (la usa `experiment_repository` via join).
  → 4.2 necesita **join a la satélite**.
- 4.1 **no necesita endpoint nuevo**: `experiment_repository.dimension_averages`
  ya recibe `by: DimensionBy = Literal["mode","method","strategy"]`. Se agrega
  `"model"` (group by `generation_model`, `coalesce` a "(sin modelo)" para NULLs,
  como hace `system_repository`).
- `collection_repository.surveys()` filtra con `WHERE non_empty` (líneas 129-139)
  → 4.3 cambia a `LEFT JOIN PairSurvey` desde `PairEvaluation` (submitted).
- Tokens legacy: 273 usos en 25 archivos bajo `pages/admin/`; los alias se
  definen en `index.css` `:root` líneas 150-164.

---

## Fase A — Nav cuadrado (capa 1)

**Componentes:** `Dashboard/index.tsx` (barra de secciones + selector `30d/90d`).

1. Cuadrar la barra de secciones top-level: sacar la pastilla envolvente
   (`rounded-full border bg-[var(--paper-2)] p-1`) → fila plana sobre la línea
   inferior que ya existe; cada `TabsTrigger` pasa a chip `rounded-sm`
   mono-uppercase (`font-mono text-[10.5px] tracking-[0.08em] uppercase px-3
   py-[7px]`), activo `bg-bg-sunk text-ink` sin sombra. **Conservar los 6 iconos
   lucide** (LayoutDashboard, FlaskConical, ClipboardList, Server, Users,
   BookOpen) y el indicador "● en vivo".
2. Aplicar el mismo estilo al selector de rango `30d/90d`.
3. **Decisión técnica:** intentar primero override por className sobre `Tabs`. Si
   `tailwind-merge` no pisa limpio `rounded-full`→`rounded-sm`/`rounded-none`,
   extraer un componente local `AdminSectionNav` (Radix Tabs crudo o botones con
   `role=tab`). Documentar cuál se eligió en `notas.md`.

**Riesgo:** override frágil del primitive. **Mitigación:** componente dedicado.
**Checkpoint:** `tsc -b` limpio; smoke visual del nav en light+dark (cuadra, iconos
intactos, activo correcto).

---

## Fase B — Dashboard: migración a v2 + arreglos del handoff (capas 2+3)

**Componentes:** `Dashboard/index.tsx` + `Dashboard/parts/**` (~24 archivos).
Migración mecánica de tokens legacy → utilities v2, aplicando los arreglos del
handoff en los componentes que correspondan. Se hace **por sección/tab** para
poder checkpointear.

Sub-pasos (un commit lógico por bloque):
1. **Shell + Resumen:** `index.tsx` (header, footer, separators), `StatsSection`,
   `StatCard`, `Sparkline`, `TimeSeriesSection`, `BreakdownSection`, `JobsSection`.
   - Handoff 3.1: sparklines con aire/legibles; quitar bordes superiores de color
     accidentales de los StatCard (acento solo donde signifique algo).
2. **Experimento:** `ExperimentTab`, `experiment/WinRateChart`,
   `experiment/DimensionChart`.
   - Handoff 3.2: en `DimensionChart`, Modo 4 deja de ser `#000` → tercer tono
     cálido (`--color-ink-soft` u oklch cálido). Paleta charts =
     `--accent`/`--success`/`--accent-cool`/`--ink-soft`, grid `--line-soft`,
     ejes mono `--ink-mute`.
3. **Recolección:** `CollectionTab`, `collection/FunnelCards`,
   `collection/EvaluatorTimes`, `collection/SurveyList`.
4. **Sistema:** `SystemTab`, `system/FailureRate`, `system/LatencyTable`,
   `system/TokensChart`, `EndpointsTab`, `ActivityTab`.
   - Handoff 3.3/3.4: tablas con ritmo (zebra `--bg-sunk` sutil o más aire) +
     números a la derecha `tabular-nums` Geist Mono; headers de tabla en dark con
     más contraste (header sobre `--bg-sunk`, borde inferior `--ink`, texto mono
     `--ink-mute`). Aplicar a `LatencyTable`/`EndpointsTab`/`ActivityTab` y demás.
5. **Usuarios / Cuentos:** `UsersTab`, `StoriesTab`, `SortableHead`,
   `PaginationBar`, `ChartCardHeader` (tablas, mismo tratamiento 3.3/3.4).

**Regla transversal:** valores theme-aware que hoy dependían de un alias se
resuelven con utilities v2; si un color necesita variar por tema y `dark:` no
sirve (CO-36), usar custom prop que swapea en `html[data-theme="dark"]`.

**Riesgos:** (a) charts con color hardcodeado fuera de `DimensionChart`;
(b) `tabular-nums` no aplicado donde había números. **Mitigación:** grep de `#000`
/ `#` hex y de `var(--` en cada archivo tras migrar.
**Checkpoint:** grep `var(--ink|paper|rule|accent|...)` → 0 en los archivos
migrados; `tsc -b` limpio; stories de `StatCard`/`Sparkline`/charts verdes; smoke
del Dashboard (los 6 tabs) light+dark.

---

## Fase C — Dashboard: features funcionales (capa 4: 4.3 + 4.1)

Backend-first cada una; tests unitarios antes de tocar el FE.

### C1 — 4.3 Puntuados sin comentarios (Recolección)
1. **Backend** `collection_repository.surveys()`: `WHERE non_empty` →
   `LEFT JOIN PairSurvey` desde `PairEvaluation` (submitted), ordenado por
   `submitted_at`/`created_at` desc; cada item incluye flag derivado
   `has_comments` (o se infiere de campos vacíos). `total` = pares evaluados (con
   y sin survey). Mantener `limit/offset`.
2. **Schema** (`schemas.py`): el item de survey permite los 3 campos NULL (ya lo
   son); agregar lo que el FE necesite para distinguir "sin comentarios".
3. **Test** `tests/unit/admin/`: pares evaluados con y sin survey → ambos
   aparecen; `total`/paginación correctos.
4. **FE** `collection/SurveyList.tsx` + `api/queries/admin.ts`: render del estado
   "sin comentarios" (los con texto siguen igual). i18n es+en.

### C2 — 4.1 Comparación de modelos (Experimento)
1. **Backend** `experiment_repository.py`: extender `DimensionBy` con `"model"` y
   agregar el branch que agrupa por `generation_model` (join al lado/story,
   `coalesce("(sin modelo)")`). Devuelve, por modelo: promedio por dimensión
   (humano + LaaJ) + `n`.
2. **Router** `admin.py`: confirmar que el endpoint de `dimension_averages`
   acepta el nuevo `by=model` (probablemente ya pasa el query param; si está
   validado contra un Literal, ampliarlo).
3. **Test** `tests/unit/admin/`: ≥2 modelos con scores → promedios/`n` correctos;
   sin datos → vacío sin crash.
4. **FE** `experiment/DimensionChart.tsx` (o sección nueva en `ExperimentTab`) +
   `DimensionBy` type en `api/queries/admin.ts`: opción/toggle "por modelo" y la
   viz (reusa el chart de dimensiones). i18n es+en.

**Riesgo:** stories sin `generation_model` (previas al campo) ensucian el grupo.
**Mitigación:** `coalesce` a "(sin modelo)" y excluir/etiquetar; reportar `n`.
**Checkpoint:** `pytest tests/unit/admin/ -v` verde; `ruff` limpio; `tsc -b`;
smoke de Recolección y Experimento light+dark.

---

## Fase D — Sub-páginas standalone (capa 2 resto + 4.2)

**Componentes:** `Pairs.tsx`, `PairDetail.tsx`, `UserDetail.tsx`,
`StoryDetail.tsx`, `EvaluatorBalance/index.tsx` (+ sus parts: `DimensionCard`,
`Meter`, `StackedBar`). Migración a v2 token-por-token; smoke por ruta.

- **Handoff 3.5 (Balance):** en `EvaluatorBalance`, subir el "actual X%" de gris
  flojo a `--ink-soft` y marcar el slider activo claramente.
- **4.2 (PairDetail, fold-in):** tras migrar `PairDetail.tsx`, exponer por cuento
  la **temperatura** y la **estrategia de interleaving**:
  1. **Backend** `metrics_repository.py` (builder de `AdminPairDetail`) +
     `schemas.py` (`AdminPairDetail`, story shape, líneas ~531): agregar
     `temperature` (de `story_generations`) e `interleaving_strategy` (join a
     `story_generation_prompts`).
  2. **Test** `tests/unit/admin/`: el pair-detail devuelve ambos campos (valor y
     NULL→ausente/"—").
  3. **FE** `PairDetail.tsx` + types: render por cuento (en el header de cada
     `<article>` o junto a `mode`/`model`). i18n es+en.

**Riesgo:** romper el contrato de `AdminPairDetail` que ya consume el FE.
**Mitigación:** solo **agregar** campos opcionales; nada se remueve/renombra.
**Checkpoint:** `pytest` verde; `tsc -b`; grep legacy → 0 en las 5 páginas; smoke
de `/admin/pairs`, `/admin/pairs/:id`, `/admin/users/:id`, `/admin/stories/:id`,
`/admin/evaluator-balance` en light+dark.

---

## Fase E — Limpieza de alias legacy + i18n + smoke final

1. **Alias legacy:** con admin ya migrado, grep **repo-wide** cada alias
   (`--ink`, `--paper`, `--paper-2`, `--card`, `--ink-2/3/4`, `--rule`,
   `--rule-soft`, `--accent`, `--accent-ink`, `--accent-soft`, `--accent-fog`,
   `--mark*`, `--warning`). Remover de `index.css` (`:root` 150-164) **solo los
   que queden con 0 consumidores en todo el repo** (incluir `.stories`, CSS,
   componentes no-admin). Los que aún se usen fuera de admin se dejan.
2. **i18n:** verificar que todas las claves nuevas (nav, features 4.1/4.2/4.3)
   existen en `es.json` **y** `en.json`.
3. **Smoke final** Playwright MCP logueado, 6 rutas, light+dark: nav cuadrado,
   0 tokens rotos, charts en paleta, tablas con ritmo, las 3 features visibles.
4. **Verificación global:** `tsc -b --force` limpio, `vitest run
   --project=storybook` verde, `pytest tests/unit/admin/ -v` verde, `ruff check`
   + `ruff format` limpios en los `.py` tocados, `docker compose up --build -d` →
   health 200.

**Riesgo:** remover un alias que un componente no-admin usaba. **Mitigación:** el
grep repo-wide es el gate; ante la mínima duda, dejar el alias.

---

## Mapa de archivos (resumen)

| Fase | Frontend | Backend | Tests |
|------|----------|---------|-------|
| A | `Dashboard/index.tsx` (+ posible `AdminSectionNav`) | — | — |
| B | `Dashboard/index.tsx` + `parts/**` (~24) | — | stories existentes |
| C | `collection/SurveyList`, `ExperimentTab`/`DimensionChart`, `api/queries/admin.ts` | `collection_repository`, `experiment_repository`, `admin.py`, `schemas.py` | `tests/unit/admin/` (4.3, 4.1) |
| D | `Pairs`, `PairDetail`, `UserDetail`, `StoryDetail`, `EvaluatorBalance/**` | `metrics_repository`, `schemas.py` (4.2) | `tests/unit/admin/` (4.2) |
| E | `index.css` (limpieza), `locales/*.json` | — | suite completa |

## Checkpoints de verificación (entre fases)

`tsc -b --force` · `vitest run --project=storybook` · `pytest tests/unit/admin/`
(C/D en adelante) · `ruff check`/`format` en `.py` tocados · grep "0 tokens
legacy en archivos migrados" · smoke Playwright light+dark de las rutas tocadas.

## Commits

Conventional Commits, sin `Co-Authored-By`, autor `lucho.capretti@gmail.com`. Un
commit lógico por sub-paso (o por fase si quedan chicos). El paquete SDD
(spec+plan+tasks) se commitea junto al primer bloque de implementación (estrategia
SDD por defecto del repo).
