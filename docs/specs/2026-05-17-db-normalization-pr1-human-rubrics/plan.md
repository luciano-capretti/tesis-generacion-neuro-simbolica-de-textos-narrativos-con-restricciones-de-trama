# Plan técnico: PR-NORM1 — Normalizar rúbricas humanas

Ver `spec.md` para Objetivo, Supuestos, Comandos y Criterios de éxito. Este documento es el "cómo".

## Decisión de scope: la data existente es descartable

**El usuario explicitó (2026-05-17) que para este refactor la DB de hoy se puede dropear: no hay que conservar rows, sólo asegurar que el schema nuevo acepte ESTRUCTURALMENTE todos los campos que el pipeline produce hoy.**

Consecuencias:
- **Migrations son schema-only**: `CREATE TABLE` + `DROP COLUMN`. Sin bloques de backfill, sin audit pre-flight de keys, sin downgrade que reconstruya JSONB desde tablas.
- **Downgrade**: vuelve al estado anterior (DROP nuevas tablas + ADD columnas dropeadas como NULL JSONB). No reconstruye data — quien quiera recuperar rows usa el dump `backups/db-pre-normalization-2026-05-17.sql`.
- **Smoke post-migration**: generar 1 par humano + 1 human eval fresh y verificar que aparecen en las tablas nuevas.
- **No-field-loss** sigue vigente, pero en sentido **estructural**: el schema nuevo debe poder representar todos los keys que el código actual escribe (5 dims canónicas en ambos casos). Verificado por inspección del código y por los tests del repo que cubren el shape esperado.

## Decisiones arquitectónicas

### D1. Reusar `judge_dimension` PG ENUM (no crear uno nuevo)
Las 5 dimensiones son las mismas que para el juez LLM. Compartir el ENUM:
- Evita drift entre rúbrica humana y rúbrica LaaJ.
- Reduce mantenimiento (una sola fuente de verdad).
- Coherente con `judge_dimension_scores` (PR-DB3).

### D2. PG ENUM nuevo `pair_side` con valores `A`/`B`
Aunque CHAR(1) + CHECK funcionaría, ENUM:
- Garantiza valores válidos a nivel tipo.
- Index-friendly (PG optimiza ENUM comparisons).
- Coherente con la convención de PR-DB2 (5 ENUMs nativos).

### D3. PK compuesta vs surrogate UUID
Ambas tablas usan **PK compuesta** (no UUID surrogate):
- `pair_dimension_scores`: PK `(pair_evaluation_id, side, dimension)` — coherente con `judge_dimension_scores` que usa `(judge_evaluation_id, dimension)`.
- `human_evaluation_dimension_scores`: PK `(human_evaluation_id, dimension)` — idem.

Razón: las filas no tienen identidad propia, son atributos descompuestos. Una UUID surrogate sería ruido.

### D4. CHECK score con `JUDGE_SCORE_MIN`/`MAX` SQL-side
El CHECK SQL es la red de seguridad. El boundary Pydantic valida primero (mejor UX, devuelve 422 con detail) pero si por bug un repo escribe directo, el CHECK previene corruption.

### D5. `payload_json` en `human_evaluation_records` se MANTIENE intacto
- Es audit trail (incluye `document_snapshot`, `saved_at`, `source`, etc.).
- Sólo se EXTRAEN los `scores` a la tabla nueva (no se DROPea la key, queda en payload por audit y para reconstruir downgrade).
- Mismo patrón que `judge_evaluations.payload_json` post-PR-DB3.

### D6. `scores_a`/`scores_b` en `pair_evaluations` se DROPEAN
A diferencia de D5, estas columnas son data viva (no audit trail). Post-backfill se eliminan.
- Downgrade reconstruye desde `pair_dimension_scores` (test obligatorio).

### D7. Upsert pattern: DELETE + INSERT atómico
Igual que `JudgeEvaluationsRepository._build_dimension_scores`:
- `db.execute(delete(...).where(...))` borra todas las filas de la PK parcial.
- `db.add_all(rows)` inserta las 5 (human) o 10 (pair) filas.
- `db.flush()` deja commit al caller (sesión transaccional).

### D8. Contrato HTTP NO cambia
- POST `/api/public/pairs/{id}/evaluate` sigue recibiendo `{scores_a: {dim: int}, scores_b: {dim: int}}`.
- GET `/api/admin/pair-evaluations/...` reconstruye el dict desde las filas relacionales.
- Cambio invisible al FE.

## Schema SQL detallado

### Migration 0026: `create_pair_dimension_scores`

```sql
-- UPGRADE (schema-only, sin backfill por scope explícito del usuario)
CREATE TYPE pair_side AS ENUM ('A', 'B');

CREATE TABLE pair_dimension_scores (
    pair_evaluation_id UUID NOT NULL
        REFERENCES pair_evaluations(id) ON DELETE CASCADE,
    side pair_side NOT NULL,
    dimension judge_dimension NOT NULL,
    score SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 10),
    PRIMARY KEY (pair_evaluation_id, side, dimension)
);

CREATE INDEX ix_pair_dimension_scores_pair_eval
    ON pair_dimension_scores (pair_evaluation_id);

-- DOWNGRADE
DROP TABLE pair_dimension_scores;
DROP TYPE pair_side;
```

### Migration 0027: `create_human_eval_dim_scores`

```sql
-- UPGRADE
CREATE TABLE human_evaluation_dimension_scores (
    human_evaluation_id UUID NOT NULL
        REFERENCES human_evaluation_records(id) ON DELETE CASCADE,
    dimension judge_dimension NOT NULL,
    score SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 10),
    PRIMARY KEY (human_evaluation_id, dimension)
);

CREATE INDEX ix_human_eval_dim_scores_eval
    ON human_evaluation_dimension_scores (human_evaluation_id);

-- DOWNGRADE
DROP TABLE human_evaluation_dimension_scores;
```

### Migration 0028: `drop_legacy_pair_scores_columns`

```sql
-- UPGRADE: data ya re-generable, sólo DROP
ALTER TABLE pair_evaluations DROP COLUMN scores_a;
ALTER TABLE pair_evaluations DROP COLUMN scores_b;

-- DOWNGRADE: re-agrega columnas nullable (sin reconstruir data — usar backup
-- backups/db-pre-normalization-2026-05-17.sql si se necesita restaurar)
ALTER TABLE pair_evaluations ADD COLUMN scores_a JSONB;
ALTER TABLE pair_evaluations ADD COLUMN scores_b JSONB;
```

**Nota sobre `human_evaluation_records.payload_json`**: NO se modifica. `scores` key sigue dentro del payload como audit (es el shape que el FE manda y que el repo persiste íntegro). La normalización es **aditiva**: las filas relacionales se crean en paralelo desde el boundary HTTP.

## Capas de código

### Capa 1: `src/core/db/enums.py`
Agregar:
```python
class PairSide(StrEnum):
    """Lado del par en evaluator-public. Modeled como PG ENUM `pair_side`."""
    A = "A"
    B = "B"
```

### Capa 2: SQLAlchemy models

**`src/core/db/models/pairing_models.py`** — agregar:
```python
class PairDimensionScore(Base):
    __tablename__ = "pair_dimension_scores"

    pair_evaluation_id: Mapped[UUID_T] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pair_evaluations.id", ondelete="CASCADE"),
        primary_key=True,
    )
    side: Mapped[PairSide] = mapped_column(
        SQLEnum(PairSide, name="pair_side", create_type=False),
        primary_key=True,
    )
    dimension: Mapped[JudgeDimension] = mapped_column(
        SQLEnum(JudgeDimension, name="judge_dimension", create_type=False),
        primary_key=True,
    )
    score: Mapped[int] = mapped_column(
        SmallInteger,
        CheckConstraint("score BETWEEN 1 AND 10", name="ck_pair_dim_score_range"),
        nullable=False,
    )

    pair_evaluation: Mapped[PairEvaluation] = relationship(back_populates="dimension_scores")
```

Agregar a `PairEvaluation`:
```python
dimension_scores: Mapped[list[PairDimensionScore]] = relationship(
    back_populates="pair_evaluation",
    cascade="all, delete-orphan",
    lazy="selectin",
)
```

**`src/core/db/models/evaluation_models.py`** — agregar `HumanEvaluationDimensionScore` análogo (sin `side`, PK = `(human_evaluation_id, dimension)`).

### Capa 3: Repositorios

**Nuevo helper genérico** en `src/core/db/repositories_helpers.py` (o inline en cada repo si prefiere keep simple):
```python
def replace_dimension_scores(
    db: Session,
    *,
    model: type[T],
    parent_fk_name: str,
    parent_id: UUID_T,
    scores: Mapping[JudgeDimension, int],
    extra_pk: Mapping[str, Any] | None = None,
) -> list[T]:
    """Reemplaza atomicamente las filas de dim scores para un parent_id.

    DELETE existing + INSERT N. El CHECK score 1..10 a nivel DB es la red
    de seguridad final.
    """
```

(decisión: NO crear el helper genérico todavía — keep simple. Cada repo tiene su método dedicado siguiendo el patrón de `_build_dimension_scores`. Promovible a helper si surge un tercer caso fuera de los 3 existentes.)

**`src/domains/stories/repositories/pair_evaluation_repository.py`** (nuevo o expandir si existe):
```python
class PairEvaluationsRepository:
    def upsert_scores(
        self,
        db: Session,
        *,
        pair_evaluation_id: UUID_T,
        scores_a: Mapping[JudgeDimension, int],
        scores_b: Mapping[JudgeDimension, int],
    ) -> None:
        db.execute(
            delete(PairDimensionScore).where(
                PairDimensionScore.pair_evaluation_id == pair_evaluation_id
            )
        )
        rows = [
            PairDimensionScore(
                pair_evaluation_id=pair_evaluation_id,
                side=PairSide.A,
                dimension=dim,
                score=score,
            )
            for dim, score in scores_a.items()
        ] + [
            PairDimensionScore(
                pair_evaluation_id=pair_evaluation_id,
                side=PairSide.B,
                dimension=dim,
                score=score,
            )
            for dim, score in scores_b.items()
        ]
        db.add_all(rows)
        db.flush()

    def get_scores_dict(
        self, db: Session, *, pair_evaluation_id: UUID_T
    ) -> tuple[dict[str, int], dict[str, int]]:
        """Reconstruye el shape {dim: score} A/B para el contrato HTTP."""
        rows = db.scalars(
            select(PairDimensionScore).where(
                PairDimensionScore.pair_evaluation_id == pair_evaluation_id
            )
        ).all()
        a = {r.dimension.value: r.score for r in rows if r.side == PairSide.A}
        b = {r.dimension.value: r.score for r in rows if r.side == PairSide.B}
        return a, b
```

**`src/domains/evaluation/repositories/human_evaluation_repository.py`** — análogo con `upsert_scores(human_eval_id, scores)`.

### Capa 4: Schemas Pydantic

**`src/domains/evaluation/schemas.py`** — agregar:
```python
DimensionScores = Annotated[
    dict[JudgeDimension, Annotated[int, Field(ge=JUDGE_SCORE_MIN, le=JUDGE_SCORE_MAX)]],
    Field(min_length=5, max_length=5),
]

class PairEvaluationCreate(BaseModel):
    """Body del POST /api/public/pairs/{id}/evaluate."""
    model_config = ConfigDict(extra="forbid")

    scores_a: DimensionScores
    scores_b: DimensionScores
    client_fingerprint: str | None = None

    @model_validator(mode="after")
    def _all_5_dims_present(self) -> Self:
        canonical = set(JudgeDimension)
        if set(self.scores_a.keys()) != canonical:
            raise ValueError("scores_a debe tener exactamente las 5 dimensiones canónicas")
        if set(self.scores_b.keys()) != canonical:
            raise ValueError("scores_b debe tener exactamente las 5 dimensiones canónicas")
        return self

class HumanEvaluationCreate(BaseModel):
    """Body del POST /api/evaluation/save (Paso 4 de /requerimiento)."""
    model_config = ConfigDict(extra="allow")  # preserva campos extra para payload_json audit

    run_id: str
    scores: DimensionScores
    document_snapshot: dict[str, Any] | None = None  # se guarda en payload_json
    # ... otros campos audit que el FE ya envía
```

### Capa 5: Routers (boundary HTTP)

**`src/api/routers/public.py`** (endpoint POST `/pairs/{id}/evaluate`):
```python
@router.post("/pairs/{pair_id}/evaluate")
def submit_pair_evaluation(
    pair_id: UUID,
    body: PairEvaluationCreate,  # ← validación Pydantic en el boundary
    db: Session = Depends(get_db),
    pair_repo: PairEvaluationsRepository = Depends(get_pair_repo),
) -> PairEvaluationResponse:
    # 1. Crear el PairEvaluation row (FK pair_id + fingerprint + submitted_at)
    eval_row = pair_repo.create(db, pair_id=pair_id, client_fingerprint=body.client_fingerprint)
    # 2. Insertar las 10 dim scores
    pair_repo.upsert_scores(
        db, pair_evaluation_id=eval_row.id,
        scores_a=body.scores_a, scores_b=body.scores_b,
    )
    db.commit()
    return PairEvaluationResponse.from_row(eval_row, body.scores_a, body.scores_b)
```

**`src/api/routers/evaluation.py`** — análogo, recibe `HumanEvaluationCreate`, llama `upsert_scores`, mantiene `payload_json` con todo el shape original (incluye `scores` y `document_snapshot` para audit).

### Capa 6: mypy strict en `src/domains/evaluation`

**`mypy.ini`** — agregar bloque:
```ini
[mypy-src.domains.evaluation.*]
strict = True
```

Esperar 5-15 errores típicos (`Any` returns, missing return types). Tipear hasta 0 errors.

## Funciones / utilidades a reusar

- **`src/core/db/enums.py:JudgeDimension`** — el ENUM ya existe, reusar.
- **`src/core/db/enums.py:JUDGE_SCORE_MIN, JUDGE_SCORE_MAX`** — constantes para el `Field(ge, le)`.
- **`src/domains/evaluation/repositories/judge_evaluations_repository.py:_build_dimension_scores`** — patrón de upsert/replace + warning de incomplete.
- **`alembic/versions/20260518_0023_create_judge_dimension_scores_with_backfill.py`** — referencia para audit previo + backfill + verificación post.
- **`tests/unit/conftest.py:_truncate_all_tables`** — fixture global para DB ephemeral.
- **`tests/unit/evaluation/test_judge_evaluations_repository.py`** — patrón de tests con scores válidos/inválidos/replace.

## Verificación end-to-end

Ver `spec.md` sección "Comandos" + "Criterios de éxito".

Adicionalmente:
```sql
-- Después de upgrade head, en psql:
SELECT COUNT(*) AS pair_dim FROM pair_dimension_scores;  -- esperado 180
SELECT COUNT(*) AS human_dim FROM human_evaluation_dimension_scores;  -- esperado 115
SELECT side, COUNT(*) FROM pair_dimension_scores GROUP BY side;  -- A=90, B=90
SELECT dimension, COUNT(*) FROM human_evaluation_dimension_scores GROUP BY dimension;  -- cada uno 23
-- Verificar reverse: downgrade 0028, scores_a vuelve y matchea
\d pair_evaluations  -- debe mostrar scores_a/scores_b post-downgrade
```

## Riesgos puntuales y mitigaciones

- **R-A**: ORM models requieren `relationship()` actualizado en ambos lados — si falta el `back_populates`, lazy load tira AttributeError en runtime. Mitigación: tests de smoke ejercitan la relación (eager `selectin`).
- **R-B**: Aplicar migration en la DB de dev arrastra los 18 + 23 rows existentes a un estado inconsistente (cols dropeadas + tabla nueva vacía). Como el usuario explicitó que la data es descartable, post-`alembic upgrade head` se hace un smoke fresh (1 par + 1 human eval) y se confirma que las tablas nuevas se pueblan. La data vieja queda muerta pero accesible via backup si hace falta inspeccionarla.
- **R-C**: Schema-only migrations no garantizan que el código repository nuevo sea capaz de hacer round-trip — el test obligatorio es `pytest tests/unit/evaluation/test_pair_evaluation_repository.py -v` con `upsert_scores` + `get_scores_dict`, idempotente y verificable.
