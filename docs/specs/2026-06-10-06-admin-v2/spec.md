# Spec: Rediseño v2 de Admin (handoff `12-AdminV2`)

> FASE 1 · SPECIFY — pendiente de OK humano antes de avanzar a PLAN.

## Objetivo

Llevar todo el panel `/admin` al lenguaje editorial del rediseño v2 según el handoff
`audit/design_handoff_tesis/prototipos/12-AdminV2.html`, **consolidando** en un único
shell con tabs lo que hoy está repartido entre el `Dashboard` (6 tabs) y rutas sueltas
(`/admin/pairs`, `/admin/balance`), y **wireando** los buscadores/filtros de tablas que
el prototipo dibuja contra los endpoints que el backend ya expone.

Es una iteración **mayoritariamente frontend**: casi todo el data-plumbing ya existe
(heatmap, estantería, rúbrica del juez con "qué le falta para el 10", filtros de
usuarios/cuentos/actividad, deltas de KPIs, serie temporal de tokens). El trabajo es
re-skin + reorganización + conectar lo que ya está.

### User stories

- Como admin, abro `/admin` y veo un **masthead editorial** ("Taller administrado") con
  indicador "en vivo", botón Actualizar y selector de rango temporal en la barra superior.
- Como admin, navego **8 tabs** (Resumen · Experimento · Recolección · Sistema · Usuarios ·
  Cuentos · **Pares** · **Balanceo**) sin salir del shell.
- Como admin, en Usuarios/Cuentos/Sistema-Actividad uso una **toolbar de búsqueda + filtros**
  que filtra de verdad (contra los query params existentes del backend).
- Como admin, entro a una ficha de detalle (usuario/cuento/par) y veo un **header editorial**
  consistente (título display con acento + meta mono + métrica grande), drop cap en los
  textos de cuento, y las tarjetas de rúbrica del juez.
- **No pierdo ninguna funcionalidad** que existe hoy (ver "Límites · Nunca").

## Supuestos

1. **Frontend-only**: no se tocan endpoints ni schemas del backend. Los filtros de
   `/users` (`q`, `role`), `/generations` (`generation_model`, `judge_model`, `mode_id`) y
   `/recent-activity` (`method`, `status_class`, `q`) **ya existen** y sólo hay que conectarlos.
   → Si durante PLAN aparece un dato que el backend no expone, se discute antes de tocar backend.
2. **Consolidación de rutas**: Pares y Balanceo pasan a ser **tabs** del shell. Las rutas
   `/admin/pairs` y `/admin/balance` se mantienen vivas como **redirect** a la tab
   correspondiente (deep-links no se rompen). Las fichas de detalle siguen siendo rutas
   (`/admin/users/:id`, `/admin/generations/:id`, `/admin/pairs/:id`).
3. **Rango temporal**: se mantienen las **6** opciones actuales (1D/2D/4D/7D/30D/90D); se
   reubica el selector al masthead/barra superior como el prototipo (que sólo dibuja 4).
4. **Tema/idioma**: dark mode vía `data-theme="dark"` (la variante `dark:` sigue rota, CO-36);
   todo texto user-facing con `t()` en es+en. El prototipo usa `var(--paper)`/`--ink`/etc.
   (capa de alias legacy) → en la app se usan las utilidades de token v2 (`bg-surface`,
   `text-ink`, `border-line`, …).
5. **Componentes existentes se conservan**: `ContributionHeatmap`, `Shelf`/`ShelfSkeleton`,
   `ScoreCard` (rúbrica con `missing_for_excellence`), `DataTable`, primitives (`Tag`,
   `Eyebrow`, `Button`) — se adaptan, no se reescriben desde cero.
6. **Escala Tailwind**: nada de `text-[Npx]` arbitrario; siempre la clase de escala más
   cercana (el prototipo usa px sueltos por ser HTML estático).
7. **Iconografía actual se mantiene** (lucide) — al usuario le gusta la que ya hay.

## Stack

- React 19 + Vite + TypeScript; Tailwind v4 CSS-first (`@theme`/`:root` en
  `frontend/src/index.css`, sin `tailwind.config.js`); shadcn `new-york`; CVA; tokens OKLCH.
- react-i18next (es+en), react-router-dom (data router), recharts, @tanstack/react-query +
  react-table, lucide-react, sonner.
- Sin cambios de backend previstos (FastAPI + SQLAlchemy ya expone todo lo necesario).

## Comandos

```bash
# Levantar (build + serve) — se corre tras cada checkpoint para que el usuario lo vea
docker compose up --build -d            # luego pollear http://localhost:8000/health → 200

# Typecheck FE (estricto, como el Docker) + tests de Storybook
cd frontend; pnpm exec tsc -b --force
cd frontend; pnpm exec vitest run --project=storybook

# Codegen (solo si cambiara el OpenAPI — no se espera en este PR)
cd frontend; pnpm codegen
```

## Estructura del proyecto

```
frontend/src/pages/admin/
  Dashboard/
    index.tsx                 # shell: masthead + 8 tabs + selector de rango
    shared.ts                 # consts (RANGE_*, NAV_*, TABLE_*) — se extiende
    parts/                    # secciones por tab (se adaptan a v2)
      <Ledger, Sparkline, *Section, *Tab, experiment/*, collection/*, system/*>
  Pairs.tsx / PairDetail.tsx  # Pairs → contenido de la tab; PairDetail re-skin completo
  EvaluatorBalance/           # → contenido de la tab Balanceo
  UserDetail.tsx / StoryDetail.tsx   # fichas: header editorial + drop cap
frontend/src/components/
  ContributionHeatmap, library/Shelf  # ya existen, se conservan
  <NUEVOS: TableToolbar, DetailHeader/FichaHead, Panel — ubicación a definir en PLAN>
docs/specs/2026-06-10-06-admin-v2/    # spec.md · plan.md · tasks.md (este paquete)
```

## Estilo de código

- Primitive `Button` siempre (nunca `<button>` nativo); `type="button"` explícito fuera de forms.
- Tokens v2: `bg-surface`, `bg-bg-sunk`, `text-ink/-soft/-mute/-faint`, `border-line/-soft`,
  `text-accent-ink`, `bg-accent-fog`, `text-danger`, `text-success`, `chart-1..5`.
- Comentarios sólo cuando el *porqué* no es obvio.
- i18n: `t("admin.…")` con key en `es.json` + `en.json`; sólo `*.stories.tsx` hardcodea.

```tsx
// patrón de panel editorial v2 (eyebrow + título con acento)
<section className="rounded-md border border-line bg-surface">
  <header className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
    <div>
      <p className="font-mono text-xs tracking-[0.2em] text-ink-mute uppercase">{t("…eyebrow")}</p>
      <h2 className="font-display text-xl font-normal text-ink">
        {t("…title")} <em className="text-accent-ink italic">{t("…titleEm")}</em>
      </h2>
    </div>
    <span className="font-mono text-xs tracking-wider text-ink-faint uppercase">{meta}</span>
  </header>
  <div className="p-5">{/* … */}</div>
</section>
```

## Estrategia de testing

- **Typecheck estricto** (`tsc -b --force`) limpio tras cada tarea.
- **Storybook/vitest** (`vitest run --project=storybook`) verde; se agregan/adaptan stories de
  los componentes nuevos (`TableToolbar`, `DetailHeader`, `Panel`, ledger) con sus estados.
- **Smoke Playwright** al cierre: las 8 tabs + las 3 fichas cargan con 0 errores de consola,
  dark mode invierte, los filtros de tablas modifican resultados.
- No se esperan tests de backend nuevos (sin cambios de backend). Si alguno apareciera, va en
  `tests/unit/admin/` con DB ephemeral.

## Límites

- **Siempre**: aplicar tokens v2 + escala Tailwind; `t()` en es+en; `Button` primitive;
  verificar con `tsc -b` + vitest; `docker compose up --build -d` tras cada checkpoint;
  conservar la iconografía lucide actual; commits Conventional sin `Co-Authored-By`.
- **Preguntar primero**: cualquier cambio de backend (endpoint/schema/migración); quitar o
  alterar una opción/funcionalidad existente; agregar dependencias nuevas; mover una ruta sin
  dejar redirect.
- **Nunca**: quitar funcionalidad ya implementada — en particular: toggle **Modelo** en
  Experimento, **comparación de candidatos** (interleaving/winner) en StoryDetail, **survey**
  (Le gustó/No le gustó/Comentarios) en PairDetail y StoryDetail, **top-endpoints** en Sistema,
  acciones **Autorizar/Revocar** + drilldown a Actividad en Usuarios, rangos **2D/4D**,
  heatmap/estantería en UserDetail. Nunca tocar la DB local (sin `down -v`/DROP/TRUNCATE).

## Criterios de éxito

1. `/admin` renderiza el masthead editorial (eyebrow + título display con acento + "en vivo" +
   Actualizar + selector de rango) y **8 tabs** funcionando.
2. Pares y Balanceo viven como tabs; `/admin/pairs` y `/admin/balance` redirigen a su tab.
3. Cada tab y cada ficha (usuario/cuento/par) usan el lenguaje v2 (panel, tablas zebra+hover,
   badges, paginación circular, ledger, gráficos) sin `text-[Npx]` arbitrario.
4. Las toolbars de búsqueda/filtros en Usuarios, Cuentos y Actividad **filtran de verdad**
   contra los endpoints existentes.
5. PairDetail y StoryDetail tienen header editorial + drop cap; StoryDetail muestra el promedio
   del juez en grande y conserva la comparación de candidatos.
6. **Cero regresiones de funcionalidad** (checklist de "Nunca" arriba verificado en el smoke).
7. `tsc -b` limpio, vitest verde, smoke sin errores de consola, dark mode correcto.

## Preguntas abiertas

- **Granularidad del PR**: el alcance es grande (8 tabs + 3 fichas + ~6 componentes
  nuevos/adaptados). Propuesta: un solo PR con **checkpoints por fase** (como el 05-admin:
  A shell/masthead, B Resumen, C Experimento+Recolección, D Sistema+tablas+toolbar,
  E Pares+Balanceo como tabs, F fichas de detalle, G smoke). Se decide en PLAN.
- **Ubicación de los componentes nuevos** (`TableToolbar`, `DetailHeader`, `Panel`): genéricos
  en `components/` vs específicos en `pages/admin/`. Se decide en PLAN.
- ¿El botón "◐ Tema" del masthead se incluye? Hoy el theme se togglea en otro lado; si ya hay
  un toggle global, no se duplica. (Tiende a: no agregar si ya existe globalmente.)
