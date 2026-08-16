# Plan: Documentación final del refactor `refactor/db-restructure`

## Contexto

PRs DB1..DB4 + NORM1..4 mergeadas a `refactor/db-restructure`. Falta cerrar con docs + PR body antes de mergear a `main`. PR puramente de docs (sin código).

## Decisiones clave

1. **Rewrite atómico** de `database.md` (no patch incremental) — el doc viejo evolucionó mal por sumas de PR; vale más borrar y rescribir desde la estructura nueva, manteniendo solo lo que conserva valor (política de normalización, validación JSONB).
2. **Auditoría primero, escritura después** — leer `src/core/db/models/*`, listar tablas/cols/CHECKs/indices contra la DB real (`\d`), y solo entonces empezar a escribir el doc. Evita afirmaciones falsas.
3. **PR body separado del README/CLAUDE.md** — el PR body es para reviewers; los docs en repo son para devs futuros. Estilos distintos.
4. **NO mergear a main** — terminamos con PR abierta + body listo + OK a esperar del usuario.

## Plan de ejecución (5 fases)

### Fase 1 — Auditoría de la DB real (~30 min)

Producir una lista exhaustiva (en notas internas, no commiteable) de:

- **18 tablas** vivas (vía `\dt`).
- **6 PG ENUMs** (vía `\dT+`).
- **CHECK constraints** de cada tabla (vía `\d <tabla>` → sección Check constraints).
- **Indices** de cada tabla (vía `\d <tabla>` → sección Indexes), distinguiendo `PRIMARY KEY` (gratis), FK indices (manuales), parciales (`WHERE deleted_at IS NOT NULL`), GIN, composites.
- **Soft-delete** por tabla (qué tabla tiene `deleted_at`, cuáles usan tombstone real, cuáles append-only sin soft-delete).
- **PG ENUMs ↔ Python StrEnum** mapping (sanity check `test_enums_pg_sync.py` ya lo garantiza, pero confirmar).

Output: archivo interno `notes.md` en `docs/specs/2026-05-18-db-restructure-docs-final/` con el inventario.

### Fase 2 — Rewrite de `database.md` (~1.5h)

Estructura nueva (12 secciones), redactada en orden:

```
1. # Database — referencia del schema actual
   (1 párrafo TL;DR: 18 tablas, 4 dominios, PG 16, SQLAlchemy 2.x, post-NORM)

2. ## Cómo leer este doc
   (tabla "buscás X → mirá Y": esquema completo → ER; tabla específica → sección dominio; decisiones de diseño → política normalización; historia → carry-over.md)

3. ## Diagrama ER
   (Mermaid actualizado; incluir todas las relaciones, todas las tablas dim_scores)

4. ## Tablas por dominio
   - ### Auth (users, sessions)
   - ### Stories (story_generations, story_documents, story_revisions,
     story_annotations, llm_text_suggestions, story_features, story_jobs)
   - ### Evaluation (judge_evaluations, judge_dimension_scores,
     human_evaluation_records, human_evaluation_dimension_scores,
     story_pairs, pair_evaluations, pair_dimension_scores, corpus_features)
   - ### Admin (user_activity_events, api_request_audit)

   Cada tabla:
   - 1 párrafo de propósito.
   - Tabla con cols clave (PK, FKs, ENUMs, JSONB legítimos, CHECKs específicos).
   - WHY de decisiones no obvias (e.g. "characters_override_json queda JSONB
     porque cada character tiene shape de Pydantic PublicCharacterIn").

5. ## Tipos custom (PG ENUMs)
   (Tabla 6 ENUMs × valores × módulo Python espejo;
    nota sobre sync via test_enums_pg_sync.py)

6. ## CHECK constraints (8 totales)
   (Tabla agregada: constraint, tabla, expresión SQL, razón)

7. ## Indices (estrategia)
   (Tabla por tipo: PKs gratis, FKs indexados manualmente, parciales por
    deleted_at, GIN sobre TEXT[], composites semánticos)

8. ## Soft-delete (política)
   (Tabla 1-línea: qué entidades usan deleted_at, cuáles append-only,
    cuáles CASCADE — sin duplicar lo que ya está en cada sección)

9. ## Política de normalización
   (Reusar la sección actual — la decision matrix + "test del olor")

10. ## Validación de payloads JSONB
    (Reusar — FeaturesPayload, JudgeEvaluationPayload, DocumentSnapshot
     con extra="allow")

11. ## Tests que defienden el schema
    (Puntero a tests/unit/db/:
     - test_enums_pg_sync.py
     - test_check_constraints.py
     - test_pair_invariant.py
     - test_judge_dimension_scores.py
     - test_normalization_invariants.py)

12. ## Historia
    (3 líneas + link a docs/process/carry-over.md y git log de
     refactor/db-restructure)
```

### Fase 3 — Cross-check + links cruzados (~30 min)

- Para cada tabla del doc: confirmar que existe en `src/core/db/models/`.
- Para cada CHECK: confirmar que existe en alguna migration o como `CheckConstraint` en el modelo.
- Para cada ENUM: confirmar que está en `src/core/db/enums.py`.
- Revisar `docs/README.md` — confirmar que sigue apuntando bien a `architecture/database.md` (no debería haber cambios, pero check).
- Revisar `CLAUDE.md` — buscar referencias al schema viejo. Update si stale.
- Revisar `README.md` raíz — verificar que la sección "Stack principal" sigue correcta (Python + FastAPI + SQLAlchemy + PG).

### Fase 4 — PR body (~30 min)

Escribir el body en `docs/specs/2026-05-18-db-restructure-docs-final/pr-body.md` siguiendo la estructura del spec. **Cifras concretas**:

- ¿Cuántas migrations totales? (contar `alembic/versions/`).
- ¿Cuántas tablas pre/post? (16 pre-NORM, 18 post-NORM).
- ¿Cuántas cols JSONB pre/post? (audit del modelo).
- ¿Cuántos tests pre/post? (244 → 264).
- ¿Cuántos módulos en mypy strict? (2 → 5).

Output: archivo `pr-body.md` listo para copy-paste a `gh pr create` cuando el usuario dé OK.

### Fase 5 — Commit + push + draft PR (~10 min)

- Commit con conventional commits: `docs(db): rewrite database.md como referencia + PR body del merge a main`.
- Push branch `docs/db-restructure-final`.
- Abrir **draft PR** contra `refactor/db-restructure` con el body. Draft permite al usuario revisar sin que CI/notificaciones se disparen y sin presión de mergear inmediatamente.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| **R1** — Auditoría manual omite una tabla/CHECK/index. | Hacer `\d` en cada tabla individualmente (no `\dt` agregado) + cross-check con `src/core/db/models/`. |
| **R2** — Doc reescrita queda más larga que la actual (sobre-engineering). | Target: ≤450 LOC (vs 348 actuales). Si excede, simplificar (tabla en vez de prosa). |
| **R3** — PR body sobrevende el refactor o falta cifras concretas. | Usar números reales (contar archivos / queries SQL), no estimaciones. |
| **R4** — Borrar accidentalmente info útil que estaba en el doc viejo. | Antes de overwrite: lectura completa del doc viejo + lista de "qué conservar" en `notes.md`. |

## Verificación end-to-end

```bash
# 1. Consistency check tablas
docker compose exec -T db psql -U tesis -d tesis -c "\dt" | wc -l
docker compose exec -T db psql -U tesis -d tesis -c "\dT" | wc -l

# 2. Conteo de migrations
ls alembic/versions/*.py | wc -l

# 3. Tests pasan (sanity, aunque no se tocó código)
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  -e PYTHONPATH=/app --entrypoint "" web pytest tests/unit/ -q

# 4. Markdown render OK (visual inspection en GitHub PR preview)
```

## Orden de implementación

1. **Auditoría** — leer modelos + DB real + carry-over → `notes.md`.
2. **Rewrite `database.md`** — siguiendo estructura nueva.
3. **Cross-check** — leer cada afirmación del doc nuevo contra fuente de verdad.
4. **Update links cruzados** si aplica (`docs/README.md`, `CLAUDE.md`).
5. **PR body** en `pr-body.md`.
6. **Commit + push + draft PR**.

## Criterios de paso a fase TASKS

- [x] Spec aprobado.
- [x] Plan en 5 fases con time-box.
- [x] Estructura del doc definida (12 secciones).
- [x] Estructura del PR body definida.
- [x] Riesgos identificados.
- [ ] **OK del usuario para pasar a fase TASKS.**
