# Tasks: PR-NORM1 — Normalizar rúbricas humanas

Ver `spec.md` (objetivo + límites) y `plan.md` (cómo). Cada task es un commit chico, verificable, ordenado por dependencia.

---

## H0. SDD bundle commit + branch + draft PR

- **Acceptance**: rama `refactor/db-normalization` existe (ya creada), bundle SDD `spec.md` + `plan.md` + `tasks.md` commiteados, draft PR abierto contra `refactor/db-normalization` (la rama base persiste hasta cerrar los 4 sub-PRs).
- **Verify**: `git log --oneline -1` muestra el commit del bundle; `gh pr list --head refactor/db-normalization-pr1` muestra el draft.
- **Files**: `docs/specs/2026-05-17-db-normalization-pr1-human-rubrics/{spec,plan,tasks}.md`.

---

## H1. `src/core/db/enums.py` — `PairSide`

- **Acceptance**: clase `PairSide(StrEnum)` con valores `A`, `B` agregada. Tests del módulo siguen verdes.
- **Verify**:
  ```bash
  docker compose exec web python -c "from src.core.db.enums import PairSide; print(PairSide.A.value, PairSide.B.value)"
  # esperado: A B
  docker compose exec web pytest tests/unit/db/ -q
  ```
- **Files**: `src/core/db/enums.py` (+1 clase, ~6 líneas).

---

## H2. Migration 0026: `create_pair_dimension_scores`

- **Acceptance**: migration crea `pair_side` ENUM + `pair_dimension_scores` table + PK compuesta + CHECK 1..10 + FK CASCADE + índice. `alembic upgrade head` y `alembic downgrade -1` corren limpio.
- **Verify**:
  ```bash
  docker compose exec web alembic upgrade head
  docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d pair_dimension_scores"'
  # debe mostrar PK (pair_evaluation_id, side, dimension), FK CASCADE, CHECK ck_*_score_range
  docker compose exec web alembic downgrade -1
  docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d pair_dimension_scores"'
  # debe fallar con "Did not find any relation"
  docker compose exec web alembic upgrade head
  ```
- **Files**: `alembic/versions/20260518_0026_create_pair_dimension_scores.py`.

---

## H3. Migration 0027: `create_human_eval_dim_scores`

- **Acceptance**: idem H2, table `human_evaluation_dimension_scores` con PK `(human_evaluation_id, dimension)` + CHECK 1..10 + FK CASCADE + índice.
- **Verify**:
  ```bash
  docker compose exec web alembic upgrade head
  docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d human_evaluation_dimension_scores"'
  docker compose exec web alembic downgrade -1 && docker compose exec web alembic upgrade head
  ```
- **Files**: `alembic/versions/20260518_0027_create_human_eval_dim_scores.py`.

---

## H4. SQLAlchemy models: `PairDimensionScore` + `HumanEvaluationDimensionScore`

- **Acceptance**: ambos models definidos con `Mapped[T]` + `mapped_column()`, PK compuesta, FK CASCADE, `relationship(back_populates=...)` en ambos lados (parent + child). El `JudgeDimension` PG ENUM se reusa con `create_type=False`.
- **Verify**:
  ```bash
  docker compose exec web python -c "
  from src.core.db.models import PairDimensionScore, HumanEvaluationDimensionScore
  print(PairDimensionScore.__table__.primary_key.columns.keys())
  print(HumanEvaluationDimensionScore.__table__.primary_key.columns.keys())
  "
  # esperado: ['pair_evaluation_id', 'side', 'dimension'] y ['human_evaluation_id', 'dimension']
  docker compose exec web mypy --config-file mypy.ini src/core
  ```
- **Files**: `src/core/db/models/pairing_models.py`, `src/core/db/models/evaluation_models.py`, `src/core/db/models/__init__.py` (re-exports).

---

## H5. Repository `PairEvaluationsRepository`

- **Acceptance**: clase con `upsert_scores(db, *, pair_evaluation_id, scores_a, scores_b)` (DELETE + INSERT atómico) + `get_scores_dict(db, *, pair_evaluation_id) -> tuple[dict, dict]` para reconstruir el contrato HTTP. Si no existe el repo previo, se crea; si existe, se expande.
- **Verify**: ejecutar H7 (los tests) cubren ambos métodos.
- **Files**: `src/domains/stories/repositories/pair_evaluation_repository.py` (nuevo o extendido).

---

## H6. Repository `HumanEvaluationRepository`

- **Acceptance**: análogo a H5 — `upsert_scores(db, *, human_evaluation_id, scores)` + `get_scores_dict(db, *, human_evaluation_id) -> dict`. Mantiene la lógica existente de guardar `payload_json` íntegro (no la modifica).
- **Verify**: ejecutar H8.
- **Files**: `src/domains/evaluation/repositories/human_evaluation_repository.py` (nuevo o extendido).

---

## H7. Tests `test_pair_evaluation_repository.py`

- **Acceptance**: 5 tests verdes:
  1. `test_upsert_scores_inserts_10_rows`: 5 dims × {A,B} = 10 filas tras upsert.
  2. `test_upsert_scores_replaces_on_reupsert`: 2 upserts dejan 10 filas con valores del segundo.
  3. `test_get_scores_dict_reconstructs_contract_shape`: round-trip preserva los 2 dicts.
  4. `test_check_score_out_of_range_raises_integrity_error`: score=0 y score=11 levantan IntegrityError.
  5. `test_fk_cascade_drops_dim_scores_on_pair_eval_delete`.
- **Verify**: `docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web pytest tests/unit/evaluation/test_pair_evaluation_repository.py -v`.
- **Files**: `tests/unit/evaluation/test_pair_evaluation_repository.py`.

---

## H8. Tests `test_human_evaluation_repository.py`

- **Acceptance**: 4 tests verdes:
  1. `test_upsert_scores_inserts_5_rows`.
  2. `test_upsert_scores_replaces_on_reupsert`.
  3. `test_payload_json_preserves_audit_fields`: `document_snapshot`, `saved_at`, `source` siguen accesibles después del refactor.
  4. `test_check_score_out_of_range_raises_integrity_error`.
- **Verify**: `pytest tests/unit/evaluation/test_human_evaluation_repository.py -v`.
- **Files**: `tests/unit/evaluation/test_human_evaluation_repository.py`.

---

## H9. Pydantic schemas: `PairEvaluationCreate` + `HumanEvaluationCreate`

- **Acceptance**: schemas validan `scores: dict[JudgeDimension, int]` con `Field(ge=1, le=10)` + model_validator que exige las 5 dims canónicas exactas. `HumanEvaluationCreate` usa `extra="allow"` para que el payload_json conserve campos extra. Tests de validación rechazan score=0/11 y dim faltante.
- **Verify**:
  ```bash
  docker compose exec web pytest tests/unit/evaluation/test_schemas.py -v
  ```
- **Files**: `src/domains/evaluation/schemas.py`, `tests/unit/evaluation/test_schemas.py` (extender existente).

---

## H10. Routers: subir validación al boundary

- **Acceptance**:
  - POST `/api/public/pairs/{id}/evaluate` recibe `PairEvaluationCreate` (FastAPI valida automáticamente, 422 si malformado). Llama `pair_repo.create(...)` + `upsert_scores(...)` + `db.commit()`.
  - POST `/api/evaluation/save` recibe `HumanEvaluationCreate`. Llama `human_eval_repo.create(...)` + `upsert_scores(...)`.
  - Ambos endpoints siguen devolviendo el mismo shape al FE (smoke en H14 lo verifica).
- **Verify**:
  ```bash
  docker compose exec web pytest tests/unit/evaluation/ tests/unit/stories/test_pairs.py -q
  # request inválido devuelve 422
  curl -X POST http://localhost:8000/api/public/pairs/<id>/evaluate -d '{"scores_a":{}, "scores_b":{}}' -H 'Content-Type: application/json'
  # esperado: 422 con detail de validación
  ```
- **Files**: `src/api/routers/public.py`, `src/api/routers/evaluation.py`.

---

## H11. DROP scores_a/scores_b — Migration 0028

- **Acceptance**: migration `drop_legacy_pair_scores_columns` corre. `\d pair_evaluations` no muestra `scores_a` ni `scores_b`. Downgrade re-agrega como NULL JSONB (sin reconstruir data).
- **Verify**:
  ```bash
  docker compose exec web alembic upgrade head
  docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d pair_evaluations" | grep -E "scores_(a|b)"'
  # esperado: vacío (no más cols)
  docker compose exec web alembic downgrade -1
  docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d pair_evaluations" | grep -E "scores_(a|b)"'
  # esperado: 2 líneas, ambas nullable jsonb
  docker compose exec web alembic upgrade head
  ```
- **Files**: `alembic/versions/20260518_0028_drop_legacy_pair_scores_columns.py`, `src/core/db/models/pairing_models.py` (eliminar atributos `scores_a`/`scores_b` del `PairEvaluation` model).

---

## H12. mypy strict en `src/domains/evaluation/*`

- **Acceptance**: `mypy.ini` agrega bloque `[mypy-src.domains.evaluation.*] strict = True`. `mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation` devuelve 0 errors.
- **Verify**:
  ```bash
  docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation
  # esperado: Success: no issues found in N source files
  ```
- **Files**: `mypy.ini`, archivos en `src/domains/evaluation/` (los que necesiten type hints adicionales — esperar 5-15 fixes).

---

## H13. Update `docs/architecture/database.md`

- **Acceptance**: diagrama Mermaid actualizado con `pair_dimension_scores` + `human_evaluation_dimension_scores`. Tabla de columnas JSONB legítimas baja de 19 a 17. Sección "Política de normalización" agrega regla "rúbricas multidimensionales con N filas fijas → tabla con PK compuesta y CHECK 1..10".
- **Verify**: revisión manual + `grep -E "pair_dimension_scores|human_evaluation_dimension_scores" docs/architecture/database.md` devuelve hits.
- **Files**: `docs/architecture/database.md`.

---

## H14. Smoke end-to-end + ruff full + commit final

- **Acceptance**:
  - Generar 1 par via evaluator-public + evaluar humanamente → `SELECT COUNT(*) FROM pair_dimension_scores WHERE pair_evaluation_id=<id>` = 10.
  - Generar 1 cuento /requerimiento + evaluar Paso 4 → `SELECT COUNT(*) FROM human_evaluation_dimension_scores WHERE human_evaluation_id=<id>` = 5.
  - FE muestra los scores sin cambios visuales (admin view de pair_evaluations + MisGeneraciones del cuento).
  - `ruff check .` clean.
  - Tests 225+ verde (220 base + ~5 nuevos).
  - mypy strict canarios + evaluation 0 errors.
- **Verify**:
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .
  docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web pytest tests/unit/ -q
  docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation
  # smoke manual via UI
  ```
- **Files**: ninguno (smoke + commit + push final del PR).

---

## H15. Push final + PR description

- **Acceptance**: PR body incluye: link al spec/plan/tasks, lista de migrations, comandos de verificación, screenshot del smoke, checklist de criterios de éxito (todos ✅).
- **Verify**: `gh pr view --json title,body | jq .`.
- **Files**: PR description en GitHub.

---

## Orden de ejecución

```
H0 → H1 → H2 → H3 → H4 → (H5, H6 en paralelo) → (H7, H8 en paralelo) → H9 → H10 → H11 → H12 → H13 → H14 → H15
```

Tiempo estimado total: ~6h (migrations + models 1.5h, repos + tests 2h, schemas + boundary 1.5h, mypy strict 1h, doc + smoke + PR 1h).
