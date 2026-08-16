# Plan técnico: Eliminar `api.legacy.ts` y tipar respuestas desde OpenAPI

Referencia: [`./spec.md`](./spec.md). Patrones a seguir tal cual el repo:
`src/api/routers/*.py` (decoradores + dependencias `AdminUser`/`CurrentUser`),
`src/domains/<dominio>/schemas.py` (Pydantic v2), `frontend/src/api/client.ts` (`request`,
`ApiError`), `frontend/src/api/queries|mutations/*.ts` (TanStack), `frontend/src/api/keys.ts`
(query keys), `frontend/scripts/codegen-openapi.mjs` + `frontend/src/types/api.gen.ts`.

## Idea central: vertical-slice por dominio

Como el wire pasa a `snake_case`, **el contrato cambia por endpoint**. Por eso el FE NO puede
migrarse en un PR separado del backend: cada dominio se hace de punta a punta en un mismo PR
(BE tipa → codegen → FE consume + renombra campos → borra su rebanada de legacy). Cada PR queda
shippable y reversible. `api.legacy.ts` y `api.ts` se borran **solo en el PR final**, cuando ya no
los importa nadie.

```
PR-1 auth ─→ PR-2 evaluador/options ─→ PR-3 stories ─→ PR-4 admin ─→ PR-5 limpieza+blindaje
   │              │                         │              │               │
   gate           gate                      gate           gate            gate
(OK humano + e2e verdes entre PRs)
```

Orden elegido: **auth primero** (5 endpoints, el más chico) para validar el patrón completo
end-to-end; después evaluador/options; luego stories (el más grande); luego admin (23 endpoints);
y un PR final de limpieza + regla anti-regresión.

## Patrón por endpoint (la receta que se repite)

1. **Schema de respuesta** en `src/domains/<dominio>/schemas.py` (o `admin/schemas.py`):
   ```python
   class MeResponse(BaseModel):
       model_config = ConfigDict(from_attributes=True)
       id: str
       email: str
       is_admin: bool
       # snake_case nativo; sin alias.
   ```
2. **Tipo de respuesta vía annotation de retorno** (convención fijada en PR-1, review):
   `@router.get("/api/me")` + `def api_me(...) -> MeResponse`. FastAPI infiere el `response_model`
   de la annotation; **no** se repite `response_model=` en el decorador (evita doble bookkeeping),
   salvo que el tipo de respuesta difiera del de retorno.
   - Si el handler hoy devuelve un dict camelCase, se reescribe para devolver el schema (o un dict
     `snake_case` que el schema valide). El repo deja de armar el dict camelCase a mano.
   - **`OkResponse` (`{"ok": true}`) vive en `src/api/global_schemas.py`** (cross-cutting:
     auth + evaluator_public), no en un dominio.
3. **Codegen**: `pnpm --dir frontend codegen` → `api.gen.ts` ahora trae el response type.
4. **Tipos**: exponer en `src/types/api.ts` como alias del schema generado (no a mano).
5. **Fetcher**: mover la función desde `api.legacy.ts` a `api/queries/<dominio>.ts` (lectura) o
   `api/mutations/<dominio>.ts` (escritura), usando `request()` de `@/api/client` y el tipo generado.
6. **Consumidores**: reapuntar imports (`@/lib/api` → `@/types/api` / hook / `@/api/client`) y
   **renombrar accesos de campos** camelCase→snake_case en cada uso.
7. **Borrar la rebanada**: quitar de `api.legacy.ts` los tipos/funciones de ese dominio ya migrados.
8. **Verificar**: `tsc` + `eslint` + unit del dominio + e2e relevantes + codegen idempotente.

## Backend — inventario de endpoints a tipar

| Dominio | Router | Endpoints (aprox) | Notas |
|---|---|---|---|
| auth | `routers/auth.py` | 5: `me`, `registration-status`, `login`, `logout`, `register`, `change-password` | El más chico; valida el patrón |
| stories | `routers/story.py` | ~17: `story` (sync), `story/jobs`(+`{id}`), `my/stats`, `my/counters`, `my/generations`(+`{id}`, `modes`, `favorite`, `export.pdf`), `my/evaluations`, `my/documents/{id}`(+`revisions`(+`{id}`)), `refine`, `suggestions/{id}` | El más grande |
| evaluación | `routers/evaluation.py` | human-evaluation + dimensiones | |
| options | `routers/options.py` | options, aois, experiments | Formas simples |
| public | `routers/public.py` | presets, pares públicos, health | `health` ya devuelve shape fijo |
| admin | `routers/admin.py` | 23 (ver abajo) | Más volumen; muchos dicts camelCase a mano |

Admin (los 23): `overview`, `timeseries`, `breakdown`, `experiment/win-rate`,
`experiment/dimensions`, `collection/funnel`, `collection/evaluators`, `collection/surveys`,
`system/tokens`, `system/failures`, `system/latency`, `recent-activity`, `users`,
`users/{id}/summary`, `users/{id}/generations`, `generations`, `generations/{id}`, `top-endpoints`,
`pairs`, `pairs/{id}`, `users/{id}` (PATCH rol), `evaluator/balance` (GET), `evaluator/balance` (PUT).

Los schemas admin viven en un `src/domains/admin/schemas.py` **nuevo** (hoy no existe; los dicts se
arman en los repos). Los repos (`metrics_repository.py`, `collection_repository.py`, etc.) dejan de
emitir camelCase y pasan a `snake_case` consumible por el schema.

## Frontend — el trabajo de migración

- **65 archivos** importan de `@/lib/api`/`../lib/api` (páginas `admin/*`, `MisGeneraciones`,
  `Evaluacion`, `Evaluadores`; componentes `story-book`, `misGeneraciones`, `library`,
  `evaluacion`; hooks; contextos). Cada uno se reapunta y se le renombran los campos.
- **40 funciones** de `api.legacy.ts` → repartidas entre `api/queries/*` y `api/mutations/*`
  (ya existen los archivos por dominio: `auth.ts`, `stories.ts`, `admin.ts`, `evaluator.ts`,
  `options.ts`).
- **Renombre camelCase→snake_case**: es el grueso del lado FE. Se hace por dominio, apoyándose en
  `tsc --noEmit` (cada campo viejo da error de tipo → se corrige). No hay shortcut automático seguro;
  es guiado por el compilador.
- **Barrido legacy** (PR final): borrar `api.legacy.ts` + `api.ts`; reapuntar `types/evaluator.ts`;
  borrar `lib/use{DelayedEvalNavigation,FocusTrap,ListDensity,ReducedMotion}.ts` y reapuntar sus
  imports a `@/hooks/*`; quitar los 2 re-exports `@deprecated` de `components/index.ts` y reapuntar.

## Manejo del codegen entre PRs

- Cada PR de dominio corre `pnpm codegen` tras tipar su backend → `api.gen.ts` crece con los tipos
  de ese dominio. Mantener idempotencia (header sin timestamp ya garantizado en
  `codegen-openapi.mjs`): el diff de `api.gen.ts` en cada PR debe ser **solo** el de ese dominio.
- `src/types/api.ts` se va llenando de alias a medida que cada dominio queda tipado; los tipos a
  mano de `api.legacy.ts` se borran en la misma rebanada.

## Anti-regresión (PR final)

- `eslint`: `no-restricted-imports` con patrón `**/lib/api` y `**/lib/api.legacy` → error.
- Opcional (a decidir en gate): check de CI (`grep -rn "lib/api" frontend/src` debe ser vacío) que
  falla el build. Cuando exista el `ci.yml` (ver backlog del repo), sumarlo ahí.

## Estrategia de tests (por PR)

- Unit backend del dominio verde tras agregar `response_model` (agregar asserts de shape `snake_case`
  donde falten).
- `tsc --noEmit` + `eslint` limpios en el front del dominio.
- **E2E verdes** (gate duro). En el PR de stories, atención al sync `POST /api/story` (lo usan 7
  specs) — ver decisión de la pregunta abierta #1 del spec.
- `pnpm codegen` idempotente (cero diff espurio).

## Orden de implementación + checkpoints

> Cada PR es un incremento revisable y shippable. OK humano + e2e verdes entre PRs.

- **PR-1 · auth**: schemas de respuesta auth + `response_model` en los 5 endpoints + codegen +
  migrar consumidores de tipos auth (`MeResponse`, etc.) + mover `getMe`/`getRegistrationStatus` a
  `api/queries/auth.ts` + borrar la rebanada auth de `api.legacy.ts`.
  Checkpoint: unit auth + e2e `02-auth` verdes, `tsc`/`eslint` limpios.
- **PR-2 · evaluador + options + public**: schemas + `response_model` + codegen + migrar
  `Evaluadores`, `EvaluatorApp`, presets/options + rebanada legacy.
  Checkpoint: e2e `13-evaluator-ux-hardening` (+ públicos) verdes.
- **PR-3 · stories / mis-generaciones**: schemas + `response_model` en los ~17 + codegen + migrar
  `MisGeneraciones`, `Requerimiento`, `Evaluacion`, componentes `story-book`/`library` + rebanada
  legacy. **Decidir sync endpoint** acá.
  Checkpoint: e2e `03..10` verdes.
- **PR-4 · admin**: `admin/schemas.py` nuevo + `response_model` en los 23 + repos camelCase→snake +
  codegen + migrar todo `pages/admin/*` + rebanada legacy.
  Checkpoint: unit admin + `tsc` limpios; revisión visual del panel.
- **PR-5 · limpieza + blindaje**: borrar `api.legacy.ts` + `api.ts`; reapuntar `types/evaluator.ts`
  y `types/api.ts`; borrar los 4 shims `lib/use*.ts` + 2 re-exports `components/index.ts`; regla
  anti-regresión; pasada `simplify`; `notas.md`.
  Checkpoint: `grep "lib/api" frontend/src` vacío; todo el suite verde.

## Riesgos y mitigaciones (resumen — detalle en spec)

1. `response_model` recorta en silencio → espejar campo por campo; e2e/tsc como red.
2. snake_case pre-launch → vertical-slice, e2e gate, revert fácil.
3. Sync `POST /api/story` lo usan 7 e2e → resolver pregunta abierta #1 antes del PR-3.
4. Legacy convive hasta el PR-5 → cada PR borra su rebanada.
5. Drift de `api.gen.ts` → idempotencia + diff acotado por dominio.

## Preguntas para el gate

1. Confirmar resolución del sync `POST /api/story` (tipar+dejar vs eliminar+migrar e2e) — define el
   alcance del PR-3.
2. Confirmar forma de la regla anti-regresión (solo eslint vs eslint + check de CI).
3. ¿Las ramas hijas por dominio salen de `refactor/fe-drop-api-legacy` (paraguas) o de `main`?
   Propuesta: de `main`, y la #116 se cierra al terminar referenciando los 5 PRs.
