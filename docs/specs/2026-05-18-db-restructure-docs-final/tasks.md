# Tasks: Documentación final del refactor `refactor/db-restructure`

Cada task con **Acceptance** + **Verify** + **Files**. Orden = dependencia.

---

## Bloque A — Auditoría

- [ ] **A1**: Inventario de tablas vivas con `\dt` + cross-check contra `src/core/db/models/__init__.py`.
  - **Acceptance**: lista de 18 tablas; 0 tablas que existen en DB pero no en models (o viceversa).
  - **Verify**: `docker compose exec db psql -U tesis -d tesis -c "\dt"` vs `from src.core.db.models import *`.
  - **Files**: notas en `docs/specs/2026-05-18-db-restructure-docs-final/notes.md` (no commiteable al final).

- [ ] **A2**: Inventario de PG ENUMs con `\dT+` + cross-check contra `src/core/db/enums.py`.
  - **Acceptance**: 6 ENUMs (`story_source`, `story_mode`, `pair_type`, `revision_author_kind`, `judge_dimension`, `pair_side`); cada uno con sus values; matchea Python StrEnum.
  - **Verify**: `psql \dT+` + lectura de `enums.py` + confirmar test `test_enums_pg_sync.py` está verde.
  - **Files**: append a `notes.md`.

- [ ] **A3**: Inventario de CHECK constraints — `\d <tabla>` × 18 tablas, extraer sección "Check constraints".
  - **Acceptance**: lista agregada de los 8 CHECKs esperados (score 1..10 × 3 + anchor_range × 2 + kind + status × 2 + invariantes discriminador).
  - **Verify**: count manual.
  - **Files**: append a `notes.md`.

- [ ] **A4**: Inventario de indices — `\d <tabla>` × 18, extraer sección "Indexes". Clasificar: PK (auto), FK indexado, parcial (`WHERE deleted_at IS NOT NULL`), GIN (`TEXT[]`), composite semántico.
  - **Acceptance**: tabla con columnas (tabla, índice, tipo, justificación).
  - **Verify**: count manual.
  - **Files**: append a `notes.md`.

- [ ] **A5**: Lista "qué conservar" del doc viejo. Leer `docs/architecture/database.md` actual y marcar secciones a preservar (política de normalización, validación JSONB) vs reescribir.
  - **Acceptance**: lista clara separada.
  - **Files**: append a `notes.md`.

---

## Bloque B — Rewrite `database.md`

- [ ] **B1**: Sección 1-3 (TL;DR + cómo leer + diagrama ER).
  - **Acceptance**: TL;DR ≤5 líneas con números reales; tabla "buscás X → mirá Y"; diagrama ER Mermaid actualizado con todas las tablas dim_scores y relaciones nuevas (NORM1).
  - **Files**: `docs/architecture/database.md` (overwrite).

- [ ] **B2**: Sección 4 (Tablas por dominio) — 4 sub-secciones (Auth / Stories / Evaluation / Admin).
  - **Acceptance**: cada tabla con propósito 1-línea + tabla de cols clave + WHY donde no es obvio. Total ≤200 LOC.
  - **Files**: idem.

- [ ] **B3**: Sección 5-8 (Tipos custom + CHECKs + Indices + Soft-delete).
  - **Acceptance**: 4 tablas Markdown agregadas (1 por sección); sin duplicar info de B2.
  - **Files**: idem.

- [ ] **B4**: Sección 9-10 (Política de normalización + Validación JSONB).
  - **Acceptance**: reutilizar contenido del doc actual; verificar referencias siguen correctas.
  - **Files**: idem.

- [ ] **B5**: Sección 11-12 (Tests + Historia).
  - **Acceptance**: puntero a los 5 archivos de `tests/unit/db/`; 1 párrafo de historia + link a `carry-over.md` + comando git log para detalle.
  - **Files**: idem.

---

## Bloque C — Cross-check + links cruzados

- [ ] **C1**: Validar que cada tabla mencionada en `database.md` existe en `src/core/db/models/`.
  - **Acceptance**: grep cada nombre de tabla en `src/core/db/models/` → 1+ match.
  - **Verify**: script bash 1-liner.
  - **Files**: ninguno.

- [ ] **C2**: Validar CHECK constraints — para cada CHECK del doc, encontrar el `CheckConstraint(...)` en modelo o migration.
  - **Acceptance**: 8/8 CHECKs trazables al código.
  - **Files**: ninguno (si falla, fix en B3).

- [ ] **C3**: Revisar `docs/README.md`, `CLAUDE.md`, `README.md` raíz.
  - **Acceptance**: 0 referencias a estructura pre-refactor (e.g. `infrastructure/db/models.py` que era el path viejo).
  - **Verify**: grep en esos 3 files; fixear si aparece algo stale.
  - **Files**: estos 3 si necesitan update.

- [ ] **C4**: Verificar LOC del doc ≤ 450.
  - **Acceptance**: `wc -l docs/architecture/database.md` ≤ 450.
  - **Verify**: comando.
  - **Files**: ninguno (si excede, simplificar B2 con más tablas y menos prosa).

---

## Bloque D — PR body

- [ ] **D1**: Recolectar cifras concretas:
  - Total migrations en `alembic/versions/` (`ls | wc -l`).
  - Tablas pre/post (16 → 18; verificar contando models).
  - Tests pre/post (244 → 264 confirmado en CO-2 closure).
  - Módulos mypy strict (2 → 5).
  - PG ENUMs pre/post (0 → 6, con 4 en CO-7 + 2 en NORM).
  - Cols JSONB de shape cerrado dropeadas (contar migrations 0028, 0030-0037, 0039-0040).
  - **Acceptance**: cada cifra cross-checked contra el repo (no inventada).
  - **Files**: `pr-body.md` (nuevo).

- [ ] **D2**: Escribir `pr-body.md` siguiendo estructura del spec (TL;DR → magnitud → por bucket → decisiones → bugs cazados → tests → carry-overs → smoke → próximos pasos).
  - **Acceptance**: body sin claims sin respaldo; cada decisión con WHY.
  - **Files**: `docs/specs/2026-05-18-db-restructure-docs-final/pr-body.md`.

---

## Bloque E — Cierre

- [ ] **E1**: Borrar `notes.md` interno (era scratch, no commiteable).
  - **Acceptance**: file no existe.
  - **Files**: delete `notes.md`.

- [ ] **E2**: Commit + push.
  - **Acceptance**: commit message con conventional commits (`docs(db): ...`); branch pusheada.
  - **Verify**: `git log -1` + `git push`.
  - **Files**: ninguno.

- [ ] **E3**: Abrir **DRAFT** PR contra `refactor/db-restructure`.
  - **Acceptance**: PR draft creada con el body de `pr-body.md` adaptado. **NO mergear**.
  - **Verify**: `gh pr view --json isDraft`.
  - **Files**: ninguno.

---

## Criterios de paso a fase IMPLEMENT

- [x] Spec + plan aprobados.
- [x] Tasks ordenadas por dependencia.
- [x] Cada bloque tiene Acceptance / Verify / Files explícitos.
- [x] E3 explícitamente marca PR como **DRAFT** (sin merge automático).
- [ ] **OK del usuario para arrancar IMPLEMENT.**
