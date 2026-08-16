# Spec: Rediseño v2 de Admin (dashboard + sub-páginas)

> Fase SPECIFY del workflow `spec-driven-development`. Rama
> `feat/rediseno-v2/05-admin`. Pantalla 05 del rediseño v2
> (handoff `audit/design_handoff_tesis/pantallas/05-admin.md`).

## Objetivo

Llevar el panel de administración (`/admin` y sus sub-rutas) al sistema visual
v2. Hoy es **la única pantalla que sigue pre-v2**: el `Dashboard` y sus ~25
sub-partes pintan con la **capa de alias legacy** de `index.css`
(`var(--ink)`, `var(--paper-2)`, `var(--rule-soft)`, `var(--accent-ink)`…),
que apunta a los tokens v2 pero no usa utilities/primitives v2 de forma
idiomática. Además le faltan los arreglos de diseño concretos del handoff.

Cuatro capas de trabajo:

1. **Nav cuadrado.** Reemplazar la barra de tabs (pastilla redonda del
   primitive `Tabs`) por la barra plana/cuadrada del handoff (`.ad-tab`),
   **conservando los 6 iconos lucide actuales**.
2. **Migración a v2.** Sacar la dependencia de los alias legacy en `pages/admin/`
   y usar tokens/utilities/primitives v2 directos (273 usos en 25 archivos).
   Sin tocar la lógica de datos (TanStack Query, tablas, drilldowns).
3. **Arreglos del handoff** (los 5 puntos de `05-admin.md` §"Arreglos concretos").
4. **Features funcionales nuevas** (pedidas en SPECIFY). Ninguna requiere
   migración de DB — todos los campos ya existen:
   - **4.1 Comparación de modelos.** Métrica nueva: scores promedio (humano + LaaJ,
     por dimensión) **agrupados por `generation_model`** — i.e. cómo puntúan los
     cuentos generados por el modelo GPT del pool vs el Gemini del pool (juzgados
     por el mismo juez Gemini). Agregación read-only + endpoint + viz en el tab
     Experimento. Ya hay `by_model` para tokens/latencia/fallos; falta el de
     *calidad de scores*.
   - **4.2 Temperatura + interleaving en PairDetail.** Exponer
     `story_generations.temperature` y `.interleaving_strategy` (ya persistidos por
     cuento) en `/admin/pairs/:id`.
   - **4.3 Puntuados sin comentarios en Recolección.** Hoy
     `collection_repository.surveys()` filtra `non_empty` → los pares evaluados sin
     texto de encuesta no aparecen. Cambiar a `LEFT JOIN` para listar también esos
     (estado "sin comentarios"), ajustando conteo y paginación.

**Es un dashboard, no una revista.** La firma editorial entra con moderación:
headers en Fraunces, KPIs grandes en Fraunces, paleta cálida en los charts.
Las tablas se mantienen densas y legibles — es una herramienta de trabajo.

### User stories

- Como admin, veo una barra de secciones cuadrada y compacta (estética panel de
  control) con los mismos iconos que ya conozco.
- Como admin, las tarjetas KPI son calmas y legibles (sparklines con aire, sin
  bordes de color accidentales).
- Como admin, los charts respetan la paleta del sistema (sin negro puro) y las
  tablas tienen ritmo (zebra sutil, números tabulares a la derecha).
- Como admin en dark, los headers de tabla tienen contraste suficiente.
- Como admin, veo una métrica que compara la calidad de los cuentos según el
  modelo que los generó (GPT vs Gemini), por dimensión.
- Como admin, en el detalle de un par veo con qué temperatura y qué estrategia de
  interleaving se generó cada cuento.
- Como admin, en Recolección veo también los pares que fueron puntuados pero no
  dejaron comentarios (no solo los que comentaron).

## Supuestos

> Decisiones cerradas con el humano en SPECIFY.

1. **Nav en mono-uppercase** (como el prototipo `.ad-tab`), conservando los 6
   iconos lucide. (No "solo cuadrar esquinas" — se cambia también la tipografía.)
2. El rediseño visual **no** cambia queries/endpoints/shape de datos existentes.
   Las **3 features nuevas (capa 4) sí agregan** backend: una agregación
   read-only nueva (4.1), 2 campos extra en el schema de pair-detail (4.2), y un
   cambio de filtro `WHERE`→`LEFT JOIN` en surveys (4.3). **Ninguna requiere
   migración de Alembic** — `temperature`, `interleaving_strategy` y
   `generation_model` ya están en `story_generations`.
3. **Capa de alias legacy:** se migra admin a tokens v2 y, al final, se **removen
   de `index.css` los alias que queden sin ningún consumidor fuera de
   `pages/admin/`** (verificado por grep repo-wide, alias por alias). Los que aún
   tengan consumidores externos se dejan intactos.
4. Las **6 rutas** entran en este PR: `/admin` (Dashboard), `/admin/users/:id`,
   `/admin/stories/:id`, `/admin/pairs`, `/admin/pairs/:id`,
   `/admin/evaluator-balance`. El PLAN las secuencia en sub-fases.
5. El selector interno de rango (`30d/90d/…`) **también se cuadra** para que
   matchee la barra top-level (mismo estilo `.ad-tab`).
6. No se agregan dependencias nuevas. Charts siguen con la misma técnica actual
   (SVG inline / lo que ya usan), sólo cambian colores/ejes/grid a tokens v2.

## Stack

- React 19 + Vite + TypeScript; Tailwind v4 CSS-first (`@theme` en
  `frontend/src/index.css`, sin `tailwind.config.js`); shadcn `new-york`; CVA.
- Tokens v2 OKLCH; theming por `data-theme="dark"` en `<html>` (el variant
  `dark:` está roto → CO-36; usar custom props que swapean en
  `html[data-theme="dark"]` cuando un valor sea theme-aware).
- i18n con react-i18next (`locales/es.json` + `en.json`); todo texto con `t()`.
- Datos existentes: TanStack Query (`api/queries/admin`) — no se tocan.
- Backend (capa 4): FastAPI + SQLAlchemy 2.0 (`src/domains/admin`) + Pydantic
  schemas. Tests con pytest (DB ephemeral, ver §Estrategia de testing).

## Comandos

```bash
# Verificación FE (desde frontend/)
pnpm exec tsc -b --force          # type-check estricto (como el Docker build)
pnpm exec vitest run --project=storybook   # stories
# Levantar y revisar en vivo (desde la raíz)
docker compose up --build -d      # luego poll http://localhost:8000/health → 200
```

## Estructura del proyecto

```
frontend/src/pages/admin/
  Dashboard/
    index.tsx                 # nav top-level (foco capa 1) + layout del resumen
    shared.ts                 # RANGE_*, tipos
    parts/                    # ~25 sub-componentes (StatCard, charts, tablas, tabs)
      StatCard.tsx, Sparkline.tsx, StatsSection.tsx, TimeSeriesSection.tsx,
      BreakdownSection.tsx, JobsSection.tsx, ExperimentTab.tsx, CollectionTab.tsx,
      SystemTab.tsx, UsersTab.tsx, StoriesTab.tsx, EndpointsTab.tsx, ...
      experiment/ collection/ system/   # sub-charts y tablas
  Pairs.tsx                   # /admin/pairs
  PairDetail.tsx              # /admin/pairs/:id
  UserDetail.tsx              # /admin/users/:id
  StoryDetail.tsx             # /admin/stories/:id
  EvaluatorBalance/index.tsx  # /admin/evaluator-balance (sliders)
frontend/src/components/ui/tabs.tsx   # primitive compartido — NO se modifica
docs/specs/2026-06-09-05-admin/       # este paquete SDD

# Backend tocado por la capa 4 (features funcionales)
src/domains/admin/
  repositories/
    experiment_repository.py    # 4.1: agregación de scores por generation_model
    collection_repository.py    # 4.3: surveys() WHERE non_empty → LEFT JOIN
    metrics_repository.py        # 4.2: pair_detail() suma temperature/interleaving
  schemas.py                    # nuevos schemas (4.1) + campos extra (4.2)
src/api/routers/admin.py        # endpoint nuevo (4.1) si no reusa uno existente
frontend/src/api/queries/admin.ts  # query/types del FE para 4.1/4.2/4.3
tests/unit/admin/               # tests de las 3 agregaciones/queries nuevas
```

## Estilo de código

- **Nav cuadrado** alineado a `.ad-tab` del prototipo, conservando iconos:

```tsx
// Barra de secciones: fila plana sobre la línea inferior (no pastilla envolvente).
<TabsList className="h-auto gap-1 rounded-none border-0 bg-transparent p-0 shadow-none">
  <TabsTrigger
    value="summary"
    className={cn(
      "gap-2 rounded-sm px-3 py-[7px] font-mono text-[10.5px] tracking-[0.08em] uppercase",
      "data-[state=active]:bg-bg-sunk data-[state=active]:text-ink data-[state=active]:shadow-none",
    )}
  >
    <LayoutDashboard className="size-3.5" aria-hidden />
    {t("admin.tabs.summary")}
  </TabsTrigger>
  …
</TabsList>
```

  (Si la sobre-escritura por className sobre el primitive `rounded-full` queda
  frágil, el PLAN puede optar por un nav dedicado en vez de reusar `Tabs`.)

- **Tokens:** usar utilities v2 (`bg-surface`, `text-ink`, `border-line`,
  `bg-bg-sunk`, `text-accent-ink`…) en vez de `bg-[var(--paper-2)]` etc.
- **Escala-sobre-pixel:** preferir `rounded-sm`/`text-xs`/`gap-2` a valores
  arbitrarios cuando el token de escala coincide.
- Comentarios sólo cuando el *porqué* no es obvio.

## Estrategia de testing

- `tsc -b --force` limpio (gate del build).
- Stories de Storybook que ya existan (StatCard, Sparkline, Meter, etc.) siguen
  verdes; agregar/ajustar story del nav cuadrado si se hace componente dedicado.
- Smoke con Playwright MCP logueado (`lucho.capretti@gmail.com`) sobre las 6
  rutas en **light y dark**: el nav cuadra, no quedan tokens viejos visibles
  rotos, charts/tablas legibles. Screenshots a la raíz y limpiar.
- **Backend (capa 4):** tests unitarios en `tests/unit/admin/` con DB ephemeral
  (fixture `test_database_url`) + factories (`story_generation_factory`):
  - 4.1: agregación de scores por `generation_model` (≥2 modelos, promedios y
    conteos correctos por dimensión; vacío → lista vacía).
  - 4.3: `surveys()` ahora incluye pares evaluados sin survey (LEFT JOIN); el
    `total` y la paginación cuadran con/ sin comentarios.
  - 4.2: el pair-detail devuelve `temperature` e `interleaving_strategy`.
  Correr: `docker compose exec web pytest tests/unit/admin/ -v`.

## Límites

- **Siempre:** `tsc -b` limpio + `ruff check`/`ruff format` sobre los `.py`
  tocados antes de commit; todo texto con `t()` (es+en); primitive `Button`/`Tabs`
  (nunca `<button>` nativo); conservar `type="button"`; preservar el
  comportamiento de los flujos de datos existentes (sort, paginación, drilldowns);
  para la capa 4, tests unitarios verdes antes de cerrar.
- **Preguntar primero:** tocar el primitive `tabs.tsx` global; remover los alias
  legacy de `index.css`; agregar dependencias; cambiar copy/label existente;
  cualquier cosa que necesitara una **migración de Alembic** (no debería: los
  campos ya existen — si aparece la necesidad, frenar y consultar).
- **Nunca:** ops destructivas de DB (`DROP`/`TRUNCATE`/`down -v`/migraciones que
  borren datos); cambiar el shape de respuestas/endpoints que ya consumen otras
  pantallas; `#000` en charts (usar tono cálido de paleta); romper el contrato de
  las sub-páginas de detalle.

## Criterios de éxito

1. **Nav:** barra de secciones cuadrada (chips `rounded-sm` mono-uppercase, activo
   `bg-bg-sunk` sin sombra), **con los 6 iconos lucide actuales**, indicador "● en
   vivo" a la derecha. El selector de rango `30d/90d` matchea el mismo estilo.
   Cuadra igual en light y dark.
2. **Tokens:** 0 usos de la capa de alias legacy (`--ink`, `--paper-2`,
   `--rule-soft`, `--accent-ink`, `--ink-2/3/4`, `--rule`, `--accent*`) dentro de
   `frontend/src/pages/admin/` (grep). Además, los alias que tras la migración
   queden **sin ningún consumidor en todo el repo** se remueven de `index.css`.
3. **Handoff §Arreglos concretos:**
   - 3.1 Stat-cards: sparklines con aire/legibles; sin bordes superiores de color
     accidentales (acento sólo donde signifique algo).
   - 3.2 Chart "Dimensiones por grupo": Modo 4 deja de ser `#000` → tercer tono
     cálido de paleta (`--ink-soft` / oklch cálido).
   - 3.3 Tablas: ritmo (zebra `--bg-sunk` sutil o más aire vertical); números a la
     derecha con `tabular-nums` en Geist Mono.
   - 3.4 Headers de tabla en dark: más contraste (header sobre `--bg-sunk`, borde
     inferior `--ink`, texto mono `--ink-mute`).
   - 3.5 Balance (sliders): "actual X%" sube a `--ink-soft`; slider activo marcado.
4. **Editorial con moderación:** headers/títulos y KPIs en Fraunces; charts con
   paleta `--accent`/`--success`/`--accent-cool`/`--ink-soft`, grid `--line-soft`,
   ejes mono `--ink-mute`. Densidad de tablas intacta.
5. **Datos existentes:** ninguna query/sort/paginación/drilldown ya existente
   cambia de comportamiento.
6. **Feature 4.1 — comparación de modelos:** el tab Experimento muestra scores
   promedio (humano + LaaJ, por dimensión) por `generation_model`, con n por
   modelo. Sin datos → estado vacío, no crash.
7. **Feature 4.2 — PairDetail:** `/admin/pairs/:id` muestra, por cuento, la
   temperatura y la estrategia de interleaving usadas (o "—" si NULL).
8. **Feature 4.3 — Recolección:** la lista de "Encuesta · comentarios" incluye
   también los pares **puntuados sin comentarios** (marcados como tales); el
   conteo/paginación reflejan el total con y sin comentario.
9. Verificación verde: `tsc -b` limpio, stories pasan, `pytest tests/unit/admin/`
   verde, `ruff` limpio en los `.py` tocados, docker health 200, smoke light+dark
   de las 6 rutas OK.

## Preguntas abiertas

_(Resueltas en SPECIFY — ver Supuestos 1, 3, 4, 5.)_

1. ~~Tipografía del nav~~ → **mono-uppercase**.
2. ~~Alcance de rutas~~ → **las 6 entran en este PR**.
3. ~~Selector `30d/90d`~~ → **también se cuadra**.
4. ~~Capa de alias legacy~~ → **remover los que queden sin consumidor externo**;
   dejar intactos los que aún se usen fuera de admin.
