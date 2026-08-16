# Spec: CO-1 — Renombrar `aoi_names`/`strategy`/`aois` para desambiguar pipelines

## Objetivo

Eliminar la confusión estructural del contrato `StoryRequest`, donde dos pares de
fields con nombres engañosamente parecidos alimentan pipelines distintos:

| Antes | Después | Pipeline | Aplica a modes |
|---|---|---|---|
| `aoi_names` | `plot_schema_aois` | plot schema generation | 1, 2 |
| `strategy` | `plot_schema_strategy` | estrategia de schema-build | 1, 2 |
| `aois` | `interleaving_aois` | interleaving comparison | 3, 4 |
| `interleaving_strategy` | (sin cambio) | estrategia de interleaving | 3, 4 |

El nombre debe revelar a qué pipeline pertenece el field. Hoy un payload con
`aoi_names: [...]` y `mode: 3` es válido por schema pero se ignora silenciosamente
(mode 3 mira `aois`). Es trampa esperando a un caller nuevo y deuda autoconfesa
(los comentarios inline ya dicen "renombrar en PR follow-up").

**User story**: como desarrollador (humano o LLM) que lee el contrato del API,
quiero que el nombre del field me diga inequívocamente qué pipeline interno lo
consume, sin tener que cruzar con el mode ni leer los validators.

## Supuestos

1. Rama: `refactor/co1-rename-aoi-fields` saliendo de `refactor/backend-restructure`.
2. Slug del spec: `docs/specs/2026-05-17-co1-rename-aoi-fields/`.
3. **Naming target**: `plot_schema_aois`, `plot_schema_strategy`, `interleaving_aois`.
   `interleaving_strategy` queda igual (ya está bien nombrado).
4. **Sin breaking change visible al usuario**: el FE sigue funcionando idéntico,
   sólo cambian nombres internos del JSON request → server.
5. **Data migration**: Alembic migration que actualiza
   `story_generations.request_payload` y `story_jobs.request_payload` con
   `jsonb` rename in-place. Sin backfill validator (decisión: data migration,
   no compat shim).
6. **Scope interno**: full sweep — renombrar también variables internas en
   `src/story_engine/{aois,modes}/` cuando hereden el nombre del field. La
   API interna del generator (`build_combined_schema(aoi_names=..., interleaving_strategy=...)`)
   queda con los nombres genéricos porque sirve a ambos pipelines y no es
   parte del contrato HTTP — no introducir confusión donde no la había.
7. **FE en el mismo PR** (regla del proyecto: BE+FE juntos cuando cambia contrato).
8. **JSON configs**: `src/domains/evaluation/interleaving_experiments.json` y
   `experiments/storygen_options.json` usan `aois` y `interleaving_strategy` como
   keys; el primero se renombra a `interleaving_aois`, el segundo queda igual.
9. **Tests + e2e**: todos los tests que arman `StoryRequest` o asertan sobre
   `request_payload` se actualizan.
10. **Scripts en `experiments/` y `scripts/`**: se actualizan los que construyen
    requests o leen payloads. Los logs de runs viejos (JSON en disco bajo
    `data/app/`) NO se migran — son artefactos históricos read-only.

## Stack

Sin cambios de stack. FastAPI + Pydantic v2 + SQLAlchemy + Alembic en el BE,
React + Vite + TypeScript en el FE.

## Comandos

```bash
# Validación rápida
docker compose exec web ruff check . && docker compose exec web ruff format --check .
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth
docker compose exec web pytest tests/unit/ -v
cd frontend && npx tsc --noEmit

# Migration verification
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -1
docker compose exec web alembic upgrade head

# Smoke manual
docker compose up --build
# → login + generar mode 0, 1, 2, 3, 4 desde /requerimiento y /evaluadores
# → validar /mis-generaciones renderiza requests viejos (post-migration) y nuevos
```

## Estructura del proyecto

Sin cambios estructurales. Solo renames in-place de identificadores y keys JSON.

## Estilo de código

- Comentarios inline en `StoryRequest` actualizados al nuevo naming. Eliminar la
  nota "renombrar en PR follow-up" porque queda resuelta.
- `CARRY_OVER.md` elimina (o marca como ✅ done) la entrada CO-1.

## Estrategia de testing

- **Unit tests existentes**: actualizar todos los que construyen `StoryRequest`
  con los names viejos. Después del rename deben seguir pasando los 180 tests.
- **Nuevos tests**:
  - `tests/unit/stories/test_story_request_validation.py`: test de aliases
    legacy rechazados (no aceptamos `aoi_names`/`strategy`/`aois` en requests
    nuevos — se prefiere fail-fast sobre compat shim silencioso).
  - `tests/unit/stories/test_migration_payload.py` (nuevo): test del shape del
    payload post-migration usando un fixture con un row legacy y verificando que
    Pydantic lo parsea OK después de pasar por la migration.
- **Migration test**: Alembic upgrade → downgrade → upgrade con seed mínimo.
- **e2e Playwright**: correr suite completo post-merge (no en el PR, porque la
  e2e suite requiere docker compose up y es manual).

## Límites

- **Siempre**:
  - Mantener la rename simétrica: si renombrás un field en `StoryRequest`,
    renombrás también en `StoryGenerationParams`, en el FE, y en los JSON configs
    en el mismo commit.
  - Validar ruff + mypy strict canarios + pytest después de cada commit.
  - Probar la migration up/down/up antes de cerrar el PR.

- **Preguntar primero**:
  - Cambiar la API interna del generator (`build_combined_schema(aoi_names=...)`).
    Decisión por defecto: NO renombrar (parámetros genéricos del generator).
  - Tocar los logs JSON viejos bajo `data/app/`. Decisión por defecto: NO migrar
    (artefactos read-only).
  - Cualquier rename que afecte el OpenAPI público fuera del scope de los 4
    fields del contrato.

- **Nunca**:
  - Compat shim silencioso que acepte names viejos en requests nuevos (genera
    deuda recursiva).
  - Migration sin downgrade reversible.
  - Tirar la DB local — la migration corre `UPDATE jsonb`, no `DROP`/`TRUNCATE`.

## Criterios de éxito

1. `StoryRequest` y `StoryGenerationParams` exponen `plot_schema_aois`,
   `plot_schema_strategy`, `interleaving_aois` con sus tipos previos
   (`list[str] | None`, `InterleavingStrategy | None`, `list[str] | None`).
2. Los 4 fields viejos no aparecen en `src/`, `tests/`, ni `frontend/src/`
   (grep limpio salvo en docs históricas como `docs/specs/2026-05-16-*`).
3. `docker compose exec web pytest tests/unit/` pasa 100% (≥ 180 tests).
4. `npx tsc --noEmit` en `frontend/` pasa sin errores.
5. `ruff check .` y `mypy --config-file mypy.ini src/core src/domains/auth` limpios.
6. Migration Alembic up → down → up funciona sin errores y deja los datos
   coherentes (chequeo con SELECT manual sobre 1 row representativo).
7. Smoke manual: generación end-to-end de los 5 modes funciona; `/mis-generaciones`
   renderiza correctamente requests pre y post-migration.
8. `docs/CARRY_OVER.md` no tiene CO-1 pendiente (movido a "completados" o eliminado).

## Preguntas abiertas

Ninguna pendiente. Las 3 decisiones clave (naming, estrategia de DB legacy,
scope interno) están confirmadas con el usuario al inicio de la fase SPECIFY.
