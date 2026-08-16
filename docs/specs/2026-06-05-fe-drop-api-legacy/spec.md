# Spec: Eliminar `api.legacy.ts` y tipar respuestas end-to-end desde OpenAPI

## Objetivo

Que **no quede nada legado en la capa de API del frontend**. Hoy el front mantiene a mano
`frontend/src/lib/api.legacy.ts` (1295 LOC: 40 funciones + 72 tipos) más su passthrough
`frontend/src/lib/api.ts`. Esta feature borra ambos por completo y deja **todo el FE tipado contra
el contrato real del backend** (tipos generados desde `/openapi.json`), eliminando el riesgo de
drift FE/BE.

Usuario: el dueño/dev del repo. Beneficio: un solo origen de verdad para los tipos de la API
(el OpenAPI del backend), sin tipos de respuesta escritos a mano que se desincronizan en silencio.

## Contexto y causa raíz

El backend declara **0 `response_model`** en todos los routers (verificado: admin 0/23, story
0/17, auth 0/5, public 0/4, options, evaluation). FastAPI publica en `/openapi.json` los request
bodies (params Pydantic) pero **no** las formas de respuesta. El codegen
(`openapi-typescript` → `src/types/api.gen.ts`) solo puede generar lo que el OpenAPI describe, así
que el FE terminó tipando a mano 72 interfaces de respuesta (`AdminOverview`, `MyGenerationItem`,
`StoryMark`, `AdminPairDetail`, etc.) en `api.legacy.ts`.

Además, hoy varios repos del backend **arman los dicts de respuesta a mano en camelCase**
(`"userEmail"`, `"modeId"`, `"createdAt"`, `"pairId"` — ej. `metrics_repository.py:548-626`,
`collection_repository.py:146-151`). Eso es lo que obliga al FE a re-declarar esas formas.

Por eso esta migración es de **dos lados**, no solo del front: hay que (1) tipar las respuestas en
el backend con `response_model` y (2) regenerar + migrar todo el front a esos tipos.

## Decisiones tomadas (cerradas con el humano)

1. **Serialización del wire: `snake_case` nativo.** Los `response_model` Pydantic devuelven los
   campos en `snake_case` (idiomático Python, sin `alias`). El contrato HTTP **cambia**
   (`userEmail` → `user_email`, `modeId` → `mode_id`, etc.) y el FE adopta esos nombres vía los
   tipos generados. Se descartó la opción de preservar camelCase con `alias_generator`.
   > Implicancia: además de cambiar imports, hay que **renombrar accesos de campos** en el FE
   > (`data.userEmail` → `data.user_email`) en todos los consumidores. Es más superficie, pero deja
   > el backend limpio y un único naming.
2. **Entrega: un PR por dominio.** auth → evaluador/options → stories → admin → limpieza final.
   Reviews chicas, incremental, reversible. La PR #116 (`refactor/fe-drop-api-legacy`) queda como
   **paraguas/tracking** con este spec; los PRs por dominio salen de ramas hijas.
3. **Timing: ahora** (antes del lanzamiento a producción). El humano asume el riesgo de tocar
   superficie crítica pre-launch a cambio de no arrastrar la deuda. Mitigación: vertical-slice por
   dominio, e2e verdes como gate de cada PR (ver Riesgos).
4. **Alcance: ambos** — la capa de API del front **y** un barrido de otros restos legacy FE-facing
   (ver Alcance). Se **excluye** la compat de shapes de DB (load-bearing).

## Alcance

### Dentro
- **Backend — tipar respuestas**: crear schemas Pydantic de respuesta (`snake_case`,
  `from_attributes` donde aplique) por dominio y agregar `response_model=` a **todos** los
  endpoints de `auth`, `stories`, `evaluation`, `options`, `public`, `admin`.
- **Backend — limpiar repos**: reemplazar los dicts camelCase armados a mano por los schemas
  (`snake_case`), de modo que la respuesta salga del `response_model` y no de un dict ad-hoc.
- **Frontend — capa de API**: regenerar `api.gen.ts`; mover las 40 funciones de `api.legacy.ts` a
  `src/api/queries/*` (lecturas) y `src/api/mutations/*` (escrituras); migrar los **65 archivos**
  consumidores a `@/types/api` + hooks + `@/api/client`; renombrar accesos camelCase→snake_case;
  **borrar** `api.legacy.ts` y `api.ts`.
- **Frontend — barrido legacy FE-facing** (cheap wins ya marcados `@deprecated` y nunca removidos):
  - `src/types/evaluator.ts` (re-exporta tipos de `api.legacy.ts`) → reapuntar a tipos generados.
  - `src/types/api.ts` (nota "hasta que el backend agregue su Pydantic schema") → limpiar.
  - `src/lib/useDelayedEvalNavigation.ts`, `useFocusTrap.ts`, `useListDensity.ts`,
    `useReducedMotion.ts` (re-exports `@deprecated` "se elimina en PR 2") → borrar + reapuntar
    imports a `@/hooks/*`.
  - `src/components/index.ts` (2 re-exports `@deprecated`: FormRow, Select) → borrar + reapuntar.
- **Anti-regresión**: regla de lint/CI que falle si reaparece `lib/api` o un tipo de respuesta a
  mano fuera de `api.gen.ts`.

### Fuera (explícito)
- **Compat de shapes de DB** (load-bearing, NO tocar): `@property` que reconstruyen shapes legacy en
  `src/core/db/models/story_models.py` y `pairing_models.py`; `SCORE_MIN/MAX` re-export en
  `judge_dimensions.py`; env vars duales en `config.py`; retro-compat de `core/schemas/jsonb.py`;
  `.. deprecated::` internos de `story_engine/aois/grammar.py`. Son compat interna, no "API legacy
  del front", y tocarlos es un riesgo separado sin beneficio para este objetivo.
- **Cambios de comportamiento de negocio**: ningún endpoint cambia su lógica; solo su tipo de
  respuesta y el naming de los campos.
- **Migraciones / columnas nuevas / DB**: cero.

## Supuestos

1. Los `response_model` espejan **exactamente** los datos que cada endpoint ya devuelve (mismos
   campos, misma semántica), solo que en `snake_case` y validados por Pydantic.
2. `openapi-typescript` genera property names en `snake_case` tal como vengan del OpenAPI; el FE
   usará esos nombres (no se fuerza camelCase en el cliente).
3. El codegen es **idempotente**: con el backend levantado, `pnpm codegen` produce cero diff si el
   OpenAPI no cambió (header sin timestamp — ya está así).
4. Toda respuesta respeta el soft-delete y la semántica actual; no se introducen campos nuevos.
5. La red de seguridad (62 unit + 13 e2e) cubre los flujos principales y atrapará campos caídos por
   un `response_model` mal espejado.

## Stack

Sin dependencias nuevas. Backend: FastAPI + Pydantic v2 + SQLAlchemy (schemas de respuesta por
dominio en `src/domains/<dominio>/schemas.py`). Frontend: TanStack Query (`@/api/queries|mutations`),
transporte `@/api/client`, tipos `@/types/api` (alias de `api.gen.ts` generado con
`openapi-typescript`), zod para validación de forms (sin cambios).

## Comandos

```bash
# Backend levantado (necesario para codegen)
docker compose up

# Regenerar tipos desde el OpenAPI (idempotente)
pnpm --dir frontend codegen

# Backend: lint/format/typecheck/tests
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check --fix .
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format .
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth   # canarios strict
docker compose exec -T web python -m pytest tests/unit -q

# Frontend: typecheck / lint / tests
pnpm --dir frontend exec tsc --noEmit
pnpm --dir frontend lint
pnpm --dir frontend test

# E2E (red de seguridad de esta migración)
cd tests/e2e && npx playwright test
```

## Estructura del proyecto (qué se toca)

```
src/domains/auth/schemas.py             # + schemas de respuesta (me, registration-status, login...)
src/domains/stories/.../schemas.py      # + schemas de respuesta (story, jobs, my/*, documents...)
src/domains/evaluation/schemas.py       # + schemas de respuesta (human-evaluation, ...)
src/api/routers/{auth,story,public,options,evaluation,admin}.py  # + response_model=... por ruta
src/domains/admin/schemas.py            # NUEVO — schemas de respuesta de los 23 endpoints admin
src/domains/admin/repositories/*.py     # dicts camelCase → snake_case (salida vía schema)
frontend/src/types/api.gen.ts           # regenerado (ahora con response types en snake_case)
frontend/src/types/api.ts               # alias de los schemas generados (sin tipos a mano)
frontend/src/api/queries/*.ts           # fetchers de lectura (migrados desde legacy)
frontend/src/api/mutations/*.ts         # fetchers de escritura (migrados desde legacy)
frontend/src/lib/api.legacy.ts          # BORRADO al final
frontend/src/lib/api.ts                 # BORRADO al final
frontend/src/types/evaluator.ts         # reapuntado a tipos generados
frontend/src/lib/use*.ts (x4)           # BORRADOS (shims @deprecated)
frontend/src/components/index.ts        # quitar 2 re-exports @deprecated
docs/specs/2026-06-05-fe-drop-api-legacy/   # este spec + plan + tasks
```

## Estilo de código

- **Backend**: schemas de respuesta en `snake_case`, `model_config = ConfigDict(from_attributes=True)`
  cuando serializan desde ORM; un schema por forma de respuesta, nombrado `<Cosa>Response` /
  `<Cosa>Item`. `response_model=` explícito en el decorador. Comentar solo el porqué no obvio.
- **Frontend**: tipos desde `@/types/api`; lecturas vía `useQuery` en `api/queries/*`, escrituras vía
  `useMutation` en `api/mutations/*`; `ApiError` desde `@/api/client`; nada de tipos de respuesta a
  mano. i18n y design tokens sin cambios.

## Estrategia de testing

- **Backend**: los `response_model` aprietan el contrato; los unit tests existentes de cada dominio
  deben seguir verdes. Donde un endpoint no tenga test de shape, agregar un assert mínimo del shape
  nuevo (`snake_case`). `mypy` canarios no debe romper.
- **E2E (clave)**: los 13 specs pegan a endpoints reales y asertan shapes — son el detector
  principal de "se cayó un campo" por un `response_model` incompleto. **Verdes en cada PR de dominio**
  es gate obligatorio. OJO: 7 specs usan el sync `POST /api/story` (ver Preguntas abiertas).
- **Frontend**: `tsc --noEmit` atrapa los mismatches de tipos/campos en compilación (red principal
  del lado FE); `pnpm test` (vitest) para los componentes con test.

## Límites

- **Siempre**: respetar soft-delete y semántica actual; reusar `@/api/client` y el patrón
  queries/mutations existente; `ruff` + `tsc` + `eslint` limpios antes de commitear; Conventional
  Commits **sin `Co-Authored-By`**; codegen idempotente (cero diff espurio en `api.gen.ts`).
- **Preguntar primero**: cualquier cambio de comportamiento de un endpoint; tocar o borrar el sync
  `POST /api/story`; cualquier cosa del bloque "Fuera (explícito)".
- **Nunca**: editar migraciones a mano; tocar la DB productiva desde Claude; introducir tipos de
  respuesta a mano nuevos; agregar features.

## Criterios de éxito

1. **Backend tipado**: todos los endpoints de auth/stories/evaluation/options/public/admin declaran
   `response_model`; `/openapi.json` describe las respuestas; `pnpm codegen` genera esos tipos.
2. **Repos limpios**: no quedan dicts de respuesta armados a mano en camelCase; la salida sale del
   `response_model` en `snake_case`.
3. **Front migrado**: 0 imports de `@/lib/api` / `../lib/api`; todo consume `@/types/api` + hooks +
   `@/api/client`; accesos de campos en `snake_case`.
4. **Legacy borrado**: `api.legacy.ts`, `api.ts`, los 4 shims `lib/use*.ts` y los 2 re-exports
   `@deprecated` de `components/index.ts` ya no existen; `types/evaluator.ts` reapunta a generados.
5. **Anti-regresión**: existe una regla (lint/CI) que falla si reaparece `lib/api` o un tipo de
   respuesta a mano fuera de `api.gen.ts`.
6. **Verde de punta a punta**: `tsc --noEmit` limpio, `eslint` limpio, `pytest tests/unit` verde,
   los 13 e2e verdes, `ruff` limpio sobre lo tocado, `pnpm codegen` idempotente.
7. **`grep -rn "lib/api" frontend/src` → sin resultados.**

## Riesgos

1. **`response_model` recorta en silencio (riesgo #1).** FastAPI filtra campos no declarados en el
   schema → desaparecen de la respuesta sin error. Mitigación: espejar campo por campo; e2e/tsc como
   red; PR por dominio para acotar la superficie de cada cambio.
2. **snake_case + pre-launch (combo de mayor riesgo, asumido por el humano).** Cambiar el naming del
   wire toca todos los flujos justo antes de salir. Mitigación: vertical-slice por dominio, cada PR
   shippable y reversible (`git revert`), e2e verdes como gate duro.
3. **Sync `POST /api/story` lo usan 7 e2e.** Si se borra, hay que reescribir esos specs a flujo de
   jobs (crear + polear) — y son la red de seguridad. Ver Preguntas abiertas.
4. **`api.legacy.ts`/`api.ts` solo se borran al final** (cuando quedan 0 consumidores); hasta
   entonces conviven con la capa nueva. Mitigación: cada PR borra su "rebanada" de legacy.
5. **Drift del codegen entre PRs.** Cada PR de dominio regenera `api.gen.ts`; mantener idempotencia
   para que el diff sea solo lo del dominio.

## Preguntas abiertas (resueltas en el gate — 2026-06-05)

1. **Sync `POST /api/story`**: RESUELTO → se **tipa con `response_model` y se deja** como afordance
   síncrono del harness de e2e. No se eliminan ni reescriben los 7 specs que lo usan.
2. **Regla anti-regresión**: RESUELTO → `eslint` (`no-restricted-imports` para `**/lib/api*`). Se
   suma un check de CI (grep) recién cuando exista el `ci.yml` del repo (backlog).
3. **Ramas**: RESUELTO → las ramas hijas por dominio salen del **paraguas**
   `refactor/fe-drop-api-legacy`; cada PR de dominio mergea **al paraguas** (no a `main`). El
   paraguas va a `main` cuando los 5 PRs estén integrados y verde de punta a punta.
