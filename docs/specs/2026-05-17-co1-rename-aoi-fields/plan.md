# Plan: CO-1 rename — implementación

Referencia: [`spec.md`](./spec.md).

## Estrategia general

Un solo PR (`refactor/co1-rename-aoi-fields` → `refactor/backend-restructure`),
pero **divisible en commits lógicos** que cada uno deja CI verde. Esto permite
revisar por capas y revertir un commit puntual si algo se descubre roto.

El orden importa: el rename es **breaking** dentro de un mismo proceso (si
renombrás `StoryRequest.aoi_names` pero `mode2.py` sigue leyendo `data.aoi_names`,
el server explota al primer request mode 2). Por eso el orden es:

1. Migration Alembic primero (no rompe nada, datos quedan en el shape nuevo).
2. Rename del schema + propagación interna en un solo commit atómico.
3. FE en commit separado (no afecta al BE).
4. Configs JSON + tests + scripts + docs.

## Componentes a tocar (mapa)

### Backend (schema + dominio)
- `src/story_engine/schemas.py` — `StoryRequest` field defs + validators + docstrings.
- `src/domains/stories/schemas.py` — `StoryGenerationParams` dataclass +
  `from_request()` + `to_request_dict()`.
- `src/story_engine/modes/mode1.py` — `data.aoi_names` → `data.plot_schema_aois`.
- `src/story_engine/modes/mode2.py` — `data.aoi_names` → `data.plot_schema_aois`.
  Helper `_default_aoi_names()` queda igual (es interno, no parte del contrato).
- `src/story_engine/modes/modes.py` — `data.aois` → `data.interleaving_aois` en
  los dos sitios (modes 3 y 4). `data.interleaving_strategy` queda.

### Backend (services que arman/leen payloads)
- `src/domains/stories/services/story/generation_service.py` — lectura/escritura
  de `interleaving_strategy` (queda) y propagación del nuevo field si aplica.
- `src/domains/stories/services/story/helpers.py` — function signature usa
  `interleaving_strategy` (queda).
- `src/domains/stories/services/story/pairs.py` — `request.interleaving_strategy`
  queda; chequear si lee `request.aois` para presets.

### Backend (configs JSON internos)
- `src/domains/evaluation/interleaving_experiments.json` — 12 presets con
  `"aois": [...]` → `"interleaving_aois": [...]`. `"interleaving_strategy"` queda.

### Backend (migration)
- `alembic/versions/0013_rename_aoi_fields_in_request_payload.py` (nuevo):
  - `UPDATE story_generations SET request_payload = ...` que renombra las 3 keys
    si existen, dentro de `request_payload` (jsonb).
  - Lo mismo para `story_jobs.request_payload`.
  - Downgrade: rename inverso.
  - Idempotente (`WHERE request_payload ? 'aoi_names'`, etc.).

### Frontend
- `frontend/src/lib/api.ts` — `interface` definitions, ~6 occurrences:
  - `aoi_names?` → `plot_schema_aois?`
  - `strategy?` → `plot_schema_strategy?` (verificar contexto, puede no aplicar a
    todas las occurrences)
  - `aois?` → `interleaving_aois?`
  - `interleaving_strategy?` queda.
- `frontend/src/pages/Requerimiento.tsx`:
  - Field del request body: `aoi_names: ...` → `plot_schema_aois: ...`
  - Lectura de presets/saved: `exp.aoi_names ?? []` → `exp.plot_schema_aois ?? []`
- `frontend/src/pages/Evaluadores.tsx`: mismo patrón que Requerimiento.
- `frontend/src/pages/MisGeneraciones.tsx`: lectura de `req.aoi_names` para
  re-renderizar requests guardados — debe leer el nuevo nombre (la migration
  garantiza que los rows viejos quedan migrados).
- `frontend/src/pages/EvaluatorApp.tsx`, `Evaluacion.tsx`, `AdminStoryDetail.tsx`:
  lecturas read-only de `interleaving_strategy` (no cambian).
- `frontend/src/lib/storyModes.ts`: comentario actualizado.

### Tests
- `tests/unit/stories/test_story_request_validation.py` — fixtures + nuevos tests
  de aliases legacy rechazados.
- `tests/unit/stories/test_schemas.py` — fixtures que arman Params.
- `tests/unit/stories/test_generation_service.py` — fixtures.
- `tests/unit/stories/test_normalization.py`, `test_pairs.py`, `test_ranking.py`,
  `test_interleaving.py` — fixtures de StoryRequest.
- `tests/unit/stories/test_migration_payload.py` (nuevo) — fixture de payload
  legacy + verificación del rename.

### Scripts y experiments
- `scripts/{verify_paso1_prompts.py,generate_stories.py,test_interleaving_service.py,dump_prompts.py}` — ajustar names.
- `experiments/{data.py,run_storygen_matrix.py,test_one_story.py}` — ajustar names.
- `experiments/storygen_options.json` — chequear keys.

### Docs
- `docs/CARRY_OVER.md` — eliminar entrada CO-1.
- `docs/EXPERIMENTS.md`, `docs/DATABASE.md`, `docs/EVALUATOR_DATA.md` — actualizar
  ejemplos de payload donde aparezcan los names viejos.
- `SCHEMA_GENERATOR_GUIDE.md` — describe la API interna del generator; queda
  con `aoi_names` (no es contrato HTTP).
- `CLAUDE.md` — no requiere update (no menciona los names).
- `docs/specs/2026-05-17-pr5-tests-schemas/notas.md` y `spec.md` quedan como
  registro histórico (no se editan).

## Riesgos y mitigaciones

- **R1**: rows viejos en DB con el shape legacy → migration falla o deja datos
  inconsistentes.
  - *Mitigación*: migration idempotente con `WHERE request_payload ? 'aoi_names'`,
    test up/down/up con seed mínimo, smoke manual de `/mis-generaciones`.
- **R2**: FE deployado mientras BE todavía no recibió el rename (caso ventana
  de deploy) → requests rotos.
  - *Mitigación*: BE+FE en el mismo PR, deploy atómico. El proyecto no tiene
    pipeline blue/green, así que un docker compose up secuencial es suficiente.
- **R3**: scripts batch en `experiments/` quedan rotos silenciosamente porque
  no son parte del CI.
  - *Mitigación*: full sweep incluye chequearlos; ejecutar al menos `python -c
    'import experiments.data'` para detectar import errors.
- **R4**: Playwright e2e fails post-merge.
  - *Mitigación*: revisar `tests/e2e/specs/04-generate-mode3-judge.spec.ts` y
    `05-generate-multi-candidate.spec.ts` para detectar references a names viejos.
- **R5**: el `SCHEMA_GENERATOR_GUIDE.md` confunde a un lector futuro porque usa
  `aoi_names` como param mientras el contrato usa `interleaving_aois`/`plot_schema_aois`.
  - *Mitigación*: agregar nota explícita en el guide diciendo "este es el
    parámetro de la función interna `build_combined_schema`; el contrato HTTP
    usa nombres distintos según el mode".

## Verificación entre fases

Cada commit deja el sistema verde:

1. Migration commit: `alembic upgrade head` + downgrade + upgrade OK.
2. BE rename commit: pytest unit + ruff + mypy canarios verdes.
3. FE rename commit: `npx tsc --noEmit` + smoke manual de los 5 modes.
4. Configs/tests/scripts commit: pytest unit verde + dry-run de scripts críticos.
5. Docs commit: visual review.
