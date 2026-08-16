# Tasks: CO-1 rename

Referencia: [`spec.md`](./spec.md), [`plan.md`](./plan.md).

Orden ejecutable. Cada task tiene Acceptance + Verify + Files. Marcar `[x]`
al cerrar.

---

## C1 — Migration Alembic

- [ ] **C1.1** Crear `alembic/versions/0013_rename_aoi_fields_in_request_payload.py`
  - **Acceptance**: migration con `upgrade()` que renombra `aoi_names`→`plot_schema_aois`,
    `strategy`→`plot_schema_strategy`, `aois`→`interleaving_aois` en
    `story_generations.request_payload` y `story_jobs.request_payload`.
    Idempotente (WHERE clause con `?` jsonb operator). `downgrade()` simétrico.
  - **Verify**:
    ```
    docker compose exec web alembic upgrade head
    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head
    docker compose exec -e PGPASSWORD=$DB_PASS db psql -U tesis tesis -c \
      "SELECT request_payload->>'plot_schema_aois' FROM story_generations LIMIT 5;"
    ```
  - **Files**: `alembic/versions/0013_rename_aoi_fields_in_request_payload.py`

## C2 — BE schema + dominio

- [ ] **C2.1** Rename en `StoryRequest` (`src/story_engine/schemas.py`)
  - **Acceptance**: 3 fields renombrados (`aoi_names`→`plot_schema_aois`,
    `strategy`→`plot_schema_strategy`, `aois`→`interleaving_aois`).
    Comentarios inline actualizados; nota "renombrar en PR follow-up" eliminada.
    `validate_mode34_require_aois` renombrado a `validate_mode34_require_interleaving_aois`
    y chequea el nuevo field. `INTERLEAVING_MODES` queda.
  - **Verify**: `docker compose exec web pytest tests/unit/stories/test_schemas.py
    tests/unit/stories/test_story_request_validation.py -v` (algunos tests
    fallarán; se arreglan en C5.1).
  - **Files**: `src/story_engine/schemas.py`

- [ ] **C2.2** Rename en `StoryGenerationParams` (`src/domains/stories/schemas.py`)
  - **Acceptance**: dataclass actualiza los 3 fields y `from_request()` mapea
    `request.plot_schema_aois`→`params.plot_schema_aois`, etc.
  - **Verify**: `pytest tests/unit/stories/test_schemas.py -v -k Params`.
  - **Files**: `src/domains/stories/schemas.py`

- [ ] **C2.3** Propagar a `modes/mode1.py`, `modes/mode2.py`, `modes/modes.py`
  - **Acceptance**: lecturas `data.aoi_names` → `data.plot_schema_aois` en
    mode1/mode2. `data.aois` → `data.interleaving_aois` en modes.py (2 sitios:
    modes 3 y 4). `data.interleaving_strategy` queda.
  - **Verify**: `pytest tests/unit/ -v` (algunos fallarán todavía; cerrar en C5).
    `docker compose exec web ruff check src/story_engine/modes/`.
  - **Files**: `src/story_engine/modes/{mode1,mode2,modes}.py`

- [ ] **C2.4** Revisar services/story para reads de los fields renombrados
  - **Acceptance**: `generation_service.py`, `helpers.py`, `pairs.py` no acceden
    a `request.aoi_names` / `request.strategy` / `request.aois`. Si lo hacen,
    actualizar. `interleaving_strategy` queda.
  - **Verify**: `grep -nE "request\.(aoi_names|strategy|aois)\b" src/domains/stories/services/`
    debe estar vacío.
  - **Files**: `src/domains/stories/services/story/*.py`

## C3 — Configs JSON internos

- [ ] **C3.1** Rename keys en `interleaving_experiments.json`
  - **Acceptance**: 12 presets con `"aois"` → `"interleaving_aois"`.
    `"interleaving_strategy"` queda igual.
  - **Verify**: `python -c "import json; d=json.load(open('src/domains/evaluation/interleaving_experiments.json')); assert all('interleaving_aois' in p for p in d['experiments'])"`.
  - **Files**: `src/domains/evaluation/interleaving_experiments.json`

- [ ] **C3.2** Revisar `experiments/storygen_options.json`
  - **Acceptance**: si tiene los keys renombrados, actualizar. Si no, no-op.
  - **Verify**: visual.
  - **Files**: `experiments/storygen_options.json` (si aplica).

## C4 — Frontend

- [ ] **C4.1** Rename en `frontend/src/lib/api.ts`
  - **Acceptance**: 4 interface fields actualizados; `interleaving_strategy` queda.
  - **Verify**: `cd frontend && npx tsc --noEmit`.
  - **Files**: `frontend/src/lib/api.ts`

- [ ] **C4.2** Rename en `Requerimiento.tsx`, `Evaluadores.tsx`, `MisGeneraciones.tsx`
  - **Acceptance**: emisión del request usa los nuevos names; lectura de presets
    y saved requests usa los nuevos names (rows viejos vienen migrados).
  - **Verify**: `cd frontend && npx tsc --noEmit`. Smoke: generar mode 1, 2, 3, 4
    desde `/requerimiento` y `/evaluadores`.
  - **Files**: `frontend/src/pages/{Requerimiento,Evaluadores,MisGeneraciones}.tsx`

- [ ] **C4.3** Comment update en `storyModes.ts`
  - **Acceptance**: comentario refleja el naming nuevo.
  - **Verify**: visual.
  - **Files**: `frontend/src/lib/storyModes.ts`

## C5 — Tests

- [ ] **C5.1** Actualizar fixtures de tests unit existentes
  - **Acceptance**: todos los tests en `tests/unit/stories/` que arman
    `StoryRequest` o `StoryGenerationParams` usan los nuevos names. 180+ tests
    pasan.
  - **Verify**: `docker compose exec web pytest tests/unit/ -v`.
  - **Files**: `tests/unit/stories/test_{schemas,story_request_validation,
    generation_service,normalization,pairs,ranking,interleaving}.py`

- [ ] **C5.2** Test de rechazo de aliases legacy
  - **Acceptance**: nuevo test en `test_story_request_validation.py` que verifica
    que `StoryRequest(plot=..., aoi_names=[...])` levanta `ValidationError`
    porque `aoi_names` no es un field reconocido (Pydantic con `extra="ignore"`
    por defecto lo dropea silencioso; si es así, agregar `model_config = ConfigDict(extra="forbid")`).
    **Nota**: si forbid rompe otros flows, dejar como `extra="ignore"` y skipear
    este test con explicación en docstring.
  - **Verify**: `pytest tests/unit/stories/test_story_request_validation.py -v -k legacy`.
  - **Files**: `tests/unit/stories/test_story_request_validation.py`

- [ ] **C5.3** Test de migration payload shape
  - **Acceptance**: nuevo `tests/unit/stories/test_migration_payload.py` que
    inserta un row con shape legacy en `story_generations.request_payload`,
    corre la migration (o simula el jsonb update con SQL), y verifica que
    el resultado parseado por `StoryRequest.model_validate(payload)` no rompe.
  - **Verify**: `pytest tests/unit/stories/test_migration_payload.py -v`.
  - **Files**: `tests/unit/stories/test_migration_payload.py` (nuevo).

- [ ] **C5.4** Revisar Playwright specs
  - **Acceptance**: `tests/e2e/specs/04-generate-mode3-judge.spec.ts` y
    `05-generate-multi-candidate.spec.ts` no asertan sobre keys legacy en el
    payload. Si lo hacen, actualizar.
  - **Verify**: visual. No se corre Playwright en CI (manual).
  - **Files**: `tests/e2e/specs/*.spec.ts` (si aplica).

## C6 — Scripts y experiments

- [ ] **C6.1** Rename en scripts/
  - **Acceptance**: scripts que arman requests usan los nuevos names.
  - **Verify**: para cada script tocado, `python -c "import ast;
    ast.parse(open('scripts/X.py').read())"`. No correr (algunos requieren env).
  - **Files**: `scripts/{verify_paso1_prompts,generate_stories,test_interleaving_service,dump_prompts}.py`

- [ ] **C6.2** Rename en experiments/
  - **Acceptance**: `data.py`, `run_storygen_matrix.py`, `test_one_story.py`
    usan nuevos names.
  - **Verify**: `python -c "import experiments.data"`. Si el módulo importa
    sin errores, está OK.
  - **Files**: `experiments/{data,run_storygen_matrix,test_one_story}.py`

## C7 — Docs

- [ ] **C7.1** Eliminar entrada CO-1 de CARRY_OVER.md
  - **Acceptance**: archivo no menciona CO-1 como pendiente; opcionalmente mover
    a sección "Completados" con link al PR.
  - **Verify**: visual.
  - **Files**: `docs/CARRY_OVER.md`

- [ ] **C7.2** Actualizar ejemplos en docs de payload
  - **Acceptance**: `docs/{EXPERIMENTS,DATABASE,EVALUATOR_DATA}.md` con ejemplos
    usando nuevos names donde aparezcan.
  - **Verify**: `grep -nE "(^|\s)(aoi_names|aois)\b" docs/*.md` solo debe matchear
    en histórico (`docs/specs/2026-05-16-*`).
  - **Files**: `docs/EXPERIMENTS.md`, `docs/DATABASE.md`, `docs/EVALUATOR_DATA.md`.

- [ ] **C7.3** Nota en SCHEMA_GENERATOR_GUIDE.md
  - **Acceptance**: aclara que `build_combined_schema(aoi_names=..., interleaving_strategy=...)`
    es la API interna del generator y NO refleja los nombres del contrato HTTP.
  - **Verify**: visual.
  - **Files**: `SCHEMA_GENERATOR_GUIDE.md`

## C8 — Verificación final

- [ ] **C8.1** Smoke manual full
  - **Acceptance**: login + generar los 5 modes desde `/requerimiento` y
    `/evaluadores`. Ver `/mis-generaciones` con rows pre-migration (migrados) y
    nuevos. Admin dashboard renderiza candidates con `interleaving_strategy`.
  - **Verify**: manual.
  - **Files**: ninguno.

- [ ] **C8.2** Grep final
  - **Acceptance**:
    ```
    grep -nE "\b(aoi_names|interleaving_aois|plot_schema_aois|plot_schema_strategy)\b" \
      src/ tests/ frontend/src/ --include="*.py" --include="*.ts" --include="*.tsx"
    ```
    Solo aparecen los **nuevos** names en código vivo. Los viejos
    (`aoi_names`, `aois` como field de StoryRequest) NO aparecen en `src/`,
    `tests/`, ni `frontend/src/`. Excepción: `aoi_names_json` en
    `story_features_repository.py` y `models.py` (es otro field, no relacionado).
  - **Verify**: ver comando arriba.
  - **Files**: ninguno.

- [ ] **C8.3** CI verde
  - **Acceptance**: `pytest tests/unit/ -v`, `ruff check .`, `mypy strict canarios`,
    `npx tsc --noEmit` todos verdes.
  - **Verify**: ver comandos en `spec.md`.
  - **Files**: ninguno.

- [ ] **C8.4** Abrir PR
  - **Acceptance**: PR `refactor/co1-rename-aoi-fields` → `refactor/backend-restructure`
    con descripción que lista los renames, la migration, y los criterios de éxito.
  - **Verify**: link al PR.
  - **Files**: ninguno.
