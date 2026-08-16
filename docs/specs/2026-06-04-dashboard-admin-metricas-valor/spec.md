# Spec: Panel de admin — métricas de valor + reorganización por tema

## Objetivo

El panel `/admin` actual es **operativo** (cuántos cuentos / evaluaciones / requests hay) pero
no muestra el **resultado del experimento** ni la **calidad de la recolección** ni la **salud
técnica/costo** de la app de cara a producción. Esta feature agrega esas métricas y, de paso,
**reorganiza la navegación** del panel para que quede agrupada por tema y sea fácil de navegar.

Usuario: el dueño (admin) que necesita (a) sacar resultados para la tesis y (b) operar la app en
prod (piloto público `evaluator-public`).

Tres grupos de métricas (acordados con el humano — todos: A+B+C):

- **A — Resultados del experimento** (núcleo de la tesis)
  - **A1. Win-rate head-to-head**: con qué frecuencia gana cada modo el par, por `pair_type`
    (`0v3`, `0v4`, `3v4`) y por modo real (`a_mode`/`b_mode`). Ganador = mayor promedio humano
    de las 5 dimensiones; empate si la diferencia es menor a un umbral.
  - **A2. Promedios por dimensión × modo/método**: las 5 dimensiones (novelty, sensicality,
    pragmaticality, desarrollo_personajes, cierre_resolucion) promediadas por modo, y por
    `generation_method` / `interleaving_strategy` (de la satélite `story_generation_prompts`).
  - **FUERA DE ALCANCE — correlación humano↔LaaJ**: el juez (LaaJ) **ya no corre durante la
    generación**, así que en el flujo del evaluador público no hay score de juez para correlacionar.
    Los datos de juez que existan son históricos/parciales; no se construye esta métrica.

- **B — Salud de la recolección** (¿confío en estos datos?)
  - **B1. Embudo de evaluación**: pares creados vs evaluados (tasa de conversión), pendientes.
    Distribución real vs target del balance (presets / pair_types / models).
  - **B2. Calidad del evaluador**: evaluadores únicos (por `client_fingerprint`), evals por
    evaluador, repetidores, y **distribución de tiempo dedicado** a evaluar, partido en los **dos
    segmentos** que registra `pair_evaluations`:
    - segmento *config* (`time_init_config` → `time_finish_config`): leer la trama + personajes.
    - segmento *read+evaluate* (`time_init_readevaluate` → `time_finish_readevaluate`): leer y
      puntuar los dos cuentos.
    Sirve para detectar evaluaciones-basura (flag si el total < 60 s). Telemetría best-effort
    (puede ser NULL; se calcula solo sobre filas con ambos timestamps del segmento).
  - **B3. Comentarios de la encuesta** (`pair_surveys.liked/disliked/comments`) agregados en un
    solo lugar, paginados.

- **C — Salud técnica** (operación en prod)
  - **C1. Uso de tokens** en el tiempo y por modelo
    (`prompt_tokens`/`completion_tokens`/`total_tokens` de `story_generations`). **Sin costo**: no
    hay tabla de precios ni pricing (decisión del humano — se descartó la estimación de costo).
  - **C2. Tasa de fallos / refusals**: proporción de generaciones con `finish_reason != "stop"`
    por modelo (cortes por `length`, refusals, etc.).
  - **C3. Latencia de generación del LLM** (p50/p95 por modelo). La latencia NO es una columna pero
    SÍ está persistida dentro del JSONB `llm_response_json->>'latency_generation_ms'` (pares del
    evaluador público) y en `comparison_payload` (modos 3/4). Se consulta vía JSONB. Es la latencia
    del *modelo* escribiendo el cuento — distinta del tiempo del evaluador humano (eso es B2).

### Reorganización de la navegación (acordada)

Hoy el header de `/admin` mezcla botones sueltos (Pairs, Balance) con 4 tabs operativos
(Activity, Users, Endpoints, Stories). Se reagrupa por tema. Layout objetivo (a refinar en PLAN):

- **Resumen** (home): los StatCards + timeseries + breakdown actuales (overview operativo).
- **Experimento**: A1 + A2 (win-rate, dimensiones por modo/método).
- **Recolección**: B1 + B2 + B3 (embudo, evaluadores, tiempos, encuesta) + acceso a Pairs y Balance.
- **Sistema**: C1 + C2 + C3 (tokens, fallos/refusals, latencia de generación) + Activity +
  Endpoints (auditoría de requests).
- **Usuarios** y **Stories**: se mantienen.

Las rutas existentes (`/admin/pairs`, `/admin/pairs/:id`, `/admin/evaluator-balance`,
`/admin/stories/:id`, `/admin/users/:id`) **no cambian**; solo cambia desde dónde se accede.

## Supuestos

1. Ganador del par = mayor **promedio de las 5 dimensiones humanas** por lado; **empate si
   `|avgA − avgB| < 0.5`** (decisión del humano). Se muestra categoría "empate".
2. "Evaluador único" = `client_fingerprint` distinto (no hay login en el evaluador público).
   Métrica imperfecta y declarada como tal en la UI.
3. La telemetría de tiempo del evaluador (`time_init/finish_*`) es best-effort (puede ser NULL);
   las métricas de tiempo se calculan solo sobre filas con ambos timestamps del segmento.
4. La latencia de generación (C3) se lee del JSONB `llm_response_json->>'latency_generation_ms'`;
   filas sin esa clave se excluyen del cálculo (se reporta el n).
5. Toda métrica nueva respeta soft-delete (`deleted_at IS NULL`) como el resto del repo.
6. No se agregan columnas ni se cambian modelos existentes en esta feature.

## Stack

Sin dependencias nuevas. Backend: FastAPI + SQLAlchemy + PostgreSQL (queries agregadas en
`src/domains/admin/repositories/`). Frontend: React + Vite + TS, **recharts 2.15.4** (ya presente).
i18n con `react-i18next` (claves en `frontend/src/locales/{es,en}.json`).

## Comandos

```bash
# Backend (con bind mount para que persistan fixes en el host)
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check --fix .
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format .
docker compose exec web pytest tests/unit/admin/ -v
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth   # canarios strict

# Frontend
cd frontend && npx tsc --noEmit
```

## Estructura del proyecto

```
src/domains/admin/repositories/
  metrics_repository.py        # existente — overview/timeseries/breakdown/list_generations
  experiment_repository.py     # NUEVO — A1 win-rate, A2 dimensiones por modo/método
  collection_repository.py     # NUEVO — B1 embudo, B2 evaluadores/tiempos, B3 encuesta
  system_repository.py         # NUEVO — C1 tokens, C2 fallos/refusals, C3 latencia (JSONB)
src/api/routers/admin.py       # existente — se agregan endpoints GET nuevos
frontend/src/pages/admin/Dashboard/
  index.tsx                    # se reorganizan tabs por tema
  parts/                       # nuevos: ExperimentTab, CollectionTab, SystemTab + sub-componentes
frontend/src/api/queries/admin.ts  # nuevas queries TanStack
docs/specs/2026-06-04-dashboard-admin-metricas-valor/  # este spec + plan + tasks
```

## Estilo de código

Backend: repositorios con queries SQLAlchemy agregadas, soft-delete explícito, comentarios solo
para el porqué no obvio (igual que `metrics_repository.py`):

```python
def win_rate_by_pair_type(self, db: Session) -> list[dict[str, Any]]:
    # Ganador por par = lado con mayor promedio humano de las 5 dimensiones.
    # Se resuelve con un subquery que promedia pair_dimension_scores por (pair, side).
    ...
```

Frontend: componentes en `parts/`, queries en `api/queries/admin.ts` (patrón de
`useAdminOverview`), recharts para gráficos, i18n para todo texto, tokens de diseño de `DESIGN.md`.

## Estrategia de testing

`pytest` en `tests/unit/admin/` con DB ephemeral + factories (`story_generation_factory`, etc.).
Cada repositorio nuevo tiene un test que: siembra datos conocidos (pares con scores A/B,
generaciones con finish_reason/tokens variados, evaluaciones con telemetría) y verifica el
agregado (win-rate, promedios por dimensión, conversión, costo, tasa de fallos). Frontend:
`npx tsc --noEmit` (no hay suite de componentes admin hoy).

## Límites

- **Siempre**: respetar soft-delete; reusar primitivos UI y recharts existentes; i18n es/en;
  ruff limpio + tsc limpio antes de commitear; Conventional Commits sin `Co-Authored-By`.
- **Preguntar primero**: agregar cualquier columna/tabla a la DB; cambiar contratos de endpoints
  existentes; mover/renombrar rutas `/admin/*` existentes.
- **Nunca**: editar migraciones a mano (si hiciera falta una, se regenera con autogenerate);
  romper rutas existentes; tocar la DB productiva desde Claude.

## Criterios de éxito

1. **A1**: `/admin` (tab Experimento) muestra win-rate por `pair_type` y por modo, con n (tamaño
   de muestra) visible. Verificable: sembrando 3 pares 0v3 donde mode 3 gana 2/3 → la UI muestra
   ~67% para el modo 3.
2. **A2**: barras/heatmap de las 5 dimensiones por modo y por método, con promedio y n.
3. **B1**: KPI de conversión = evaluados/creados; lista de pendientes; real vs target del balance.
4. **B2**: nº de evaluadores únicos, evals/evaluador, e histograma de tiempo dedicado partido en
   los dos segmentos (config / read+evaluate); flag visual para evaluaciones con total < 60 s.
5. **B3**: tabla paginada de comentarios de encuesta (liked/disliked/comments) con fecha y par.
6. **C1**: serie temporal de tokens total + desglose por modelo (sin costo).
7. **C2**: tasa de `finish_reason != stop` global y por modelo.
8. **C3**: latencia de generación p50/p95 por modelo (de `llm_response_json`), con n visible.
9. **Navegación**: el panel queda agrupado por tema (Resumen / Experimento / Recolección /
   Sistema / Usuarios / Stories); ninguna ruta existente se rompe.
10. `pytest tests/unit/admin/` verde, `tsc --noEmit` limpio, ruff limpio sobre lo tocado.

## Decisiones tomadas (cerradas con el humano)

1. **Umbral de empate (A1)**: margen **0.5**; se muestra categoría "empate".
2. **Costo (C1)**: **descartado**. Se mantiene solo el uso de tokens (sin pricing).
3. **Umbral de "evaluación basura" (B2)**: **60 s** (solo flag visual, no se borra nada).
4. **Correlación humano↔LaaJ**: **fuera** — el juez ya no corre durante la generación.
5. **Latencia**: **dentro** (C3), leída del JSONB `llm_response_json` (no hay columna dedicada).

## Preguntas abiertas

1. ¿La métrica A2 por `generation_method`/`interleaving_strategy` solo aplica al subconjunto de
   generaciones que tienen fila en `story_generation_prompts` (las nuevas)? Propuesta: sí, y se
   declara el n explícitamente en la UI.
