# Spec: PR-NORM4 — Cierre del refactor (mypy admin + tests invariants + docs)

## Objetivo

Cerrar el refactor `refactor/db-normalization` con un PR de **cleanup + tests + docs**, sin migrations nuevas. Tres líneas de trabajo:

1. **mypy strict en `src/domains/admin/*`** — cierra **CO-2 completamente** (último módulo de `src/domains` que queda en lax). 20 errores auditados; mismos patrones que ya resolvimos en NORM3 (variance, `Sequence[Row]` casts, `int(callable)` mistypes).
2. **Tests de invariants** que defienden contra regresiones del refactor entero (CHECK constraints, FK CASCADE, PG ENUMs 1:1 con Python StrEnum).
3. **Docs finales**: reescribir `docs/architecture/database.md` con el schema post-NORM (tabla de JSONB legítimos baja a ~4 cols audit, sección de "política de normalización" con criterio); cerrar CO-2 y CO-9 en `carry-over.md`.

**Outcome buscado**: refactor mergeable a `main` con auditoría completa, 100% strict en `src/{core,domains/*,llm}`, doc viva, y red de tests que mantenga el invariante a futuro.

## Universo de trabajo (auditoría)

### mypy strict en admin (20 errores)

```
src/domains/admin/repositories/metrics_repository.py (13 errores)
  - line 110: `job_counts` sin annotation; `dict(Sequence[Row])` mismatch
  - lines 261-264: `_fill(Sequence[Row])` vs `_fill(list)` invariance
  - lines 309-312: `int(callable)` — bug latente (se está pasando un lambda donde se espera valor)
  - lines 385/387/393: `list[BinaryExpression].append(ColumnElement)` invariance

src/domains/admin/repositories/audit_query_repository.py (6 errores)
  - line 53: idem `int(callable)`
  - lines 81/85/88/89/92: idem `list[BinaryExpression].append(...)` invariance

src/domains/admin/repositories/users_repository.py (1 error)
  - line 53: idem invariance
```

**Bug real candidato (a confirmar)**: `int(callable)` en `metrics_repository:309-312` y `audit_query_repository:53` sugiere que se está pasando una función (probablemente `func.count(...)` sin invocar) donde se espera un valor escalar.

### Tests de invariants

Cobertura defendiendo el refactor entero (NORM1+2+3):

- `test_normalization_invariants.py`: CHECK `score 1..10` rechaza 0/11 en `judge_dim_scores` + `pair_dim_scores` + `human_eval_dim_scores`; CHECK `anchor_end > anchor_start` en `story_annotations` + `llm_text_suggestions`; FK CASCADE elimina dim_scores al borrar el parent.
- `test_enums_coverage.py`: introspección `pg_enum` vs Python StrEnum (`StorySource`, `StoryMode`, `PairType`, `RevisionAuthorKind`, `JudgeDimension`, `PairSide`) — 1:1 obligatorio.

### Docs

- `docs/architecture/database.md`: refleja schema completo post-NORM (1 nueva tabla `pair_dimension_scores`/`human_evaluation_dimension_scores`, 4 PG ENUMs, 8 CHECK constraints, JSONB legítimos baja a ~4 cols audit).
- `docs/process/carry-over.md`: cerrar CO-2 (ya queda en parcial post-NORM3); CO-9 ya cerrado en NORM2.

## Supuestos

1. **Sin migrations nuevas** — todo el trabajo de schema lo cerraron NORM1/2/3.
2. **Sin cambios de signature pública** — los fixes de mypy son anotaciones + casts + 1 bug real eventual.
3. **Tests de invariants no tocan el código de producción** — son tests defensivos puros.
4. **Time-box mypy admin**: ~1.5h (volumen menor que stories en NORM3; mismos patrones).
5. Tiempo estimado total: ~3.5h (mypy 1.5h, tests invariants 1h, docs 1h).

## Stack

- pytest + pytest-asyncio + DB ephemeral.
- mypy strict expansion a `src/domains/admin/*` — último módulo.
- SQLAlchemy 2.x para introspección `pg_enum`.
- ruff lint/format.

## Comandos

```bash
# Tests
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  -e PYTHONPATH=/app --entrypoint "" web pytest tests/unit/ -q

# Type + lint
docker compose exec web mypy --config-file mypy.ini \
  src/core src/domains src/llm
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  --entrypoint "" web ruff check .

# Smoke (sin migrations nuevas, solo confirmar que la app boota OK)
docker compose up --build
```

## Estructura del proyecto

Archivos nuevos:
```
docs/specs/2026-05-17-db-normalization-pr4-closure/
  spec.md, plan.md, tasks.md
tests/unit/db/
  test_normalization_invariants.py
  test_enums_coverage.py
```

Archivos modificados:
- `src/domains/admin/repositories/{metrics,audit_query,users}_repository.py` — anotaciones, casts, fix de `int(callable)`.
- `mypy.ini` — agregar `[mypy-src.domains.admin.*]` con strict.
- `docs/architecture/database.md` — reescritura.
- `docs/process/carry-over.md` — cerrar CO-2.

## Estilo de código

Identifiers en inglés, comentarios en español. Comments solo WHY. Para los `Sequence[Row]` casts replicar el patrón de NORM3 (list comprehension tipada). Para `int(callable)` confirmar primero si es bug real (no apagar el síntoma con `cast` sin entender).

## Estrategia de testing

- Tests de invariants viven en `tests/unit/db/` (ya hay `test_check_constraints.py`, `test_pair_invariant.py`, etc. — bucket consolidado).
- Cada test usa DB ephemeral (patrón global).
- Test de enums hace introspección via `SELECT enumlabel FROM pg_enum JOIN pg_type ON ...` y compara contra `list(StrEnum)`.

## Límites

**Siempre**:
- Confirmar `int(callable)` antes de fixearlo — puede ser bug real (1 caller, 5 LOC de diff).
- Replicar patrones de NORM3 (no inventar nuevos): list comprehension para `Row` casts, `Any` para SQLAlchemy `stmt`, etc.
- Mypy strict full + ruff clean + tests verde antes de commit.

**Preguntar primero**:
- Si tests de invariants revelan datos inconsistentes en la DB actual.
- Si el fix de `int(callable)` cambia el comportamiento runtime de admin metrics.

**Nunca**:
- Migrations nuevas (no hay scope ahí; NORM1/2/3 cerraron la parte schema).
- DROP de columnas o tablas — esto es PR de cierre, no de cambios.
- Refactorizar admin más allá de lo necesario para que mypy strict pase.

## Criterios de éxito

- [ ] `mypy --config-file mypy.ini src/core src/domains src/llm` → 0 errors.
- [ ] CO-2 cerrado en `carry-over.md` (movido a Completados con resumen).
- [ ] `tests/unit/db/test_normalization_invariants.py` cubre los 3 CHECK + FK CASCADE invariants nuevos.
- [ ] `tests/unit/db/test_enums_coverage.py` valida 1:1 PG ENUM ↔ Python StrEnum (6 enums).
- [ ] Tests 260+ verde (257 actuales + ~6 nuevos).
- [ ] Ruff check clean.
- [ ] `docs/architecture/database.md` reescrita reflejando schema post-NORM completo.
- [ ] Smoke: app boota OK, los 4 flujos siguen andando (ya validados en NORM3).

## Preguntas abiertas

- Ninguna. Si el `int(callable)` resulta ser bug real, se documenta en el commit y se agrega un test de regresión.
