# Tasks: reestructurar docs/ por temas + kebab-case

Lista accionable derivada de [`./plan.md`](./plan.md). Cada task = 1 commit en `refactor/root-folder-cleanup` (encima del cleanup ya en la rama).

Orden estricto: D1 → D6. No reordenar.

---

- [ ] **D1 — Commit del SDD (spec/plan/tasks)**
  - **Acceptance**: `docs/specs/2026-05-17-docs-restructure/` con `spec.md`, `plan.md`, `tasks.md` versionados.
  - **Verify**: `git log --oneline -1` muestra el commit; `git diff HEAD~1..HEAD --stat` lista los 3 archivos.
  - **Files**: `docs/specs/2026-05-17-docs-restructure/{spec,plan,tasks}.md`.

---

- [ ] **D2 — `architecture/` (4 archivos)**
  - **Acceptance**: `docs/architecture/{database,evaluator-data,schema-generator-guide,design}.md` existen. Los 4 originales `docs/{DATABASE,EVALUATOR_DATA,SCHEMA_GENERATOR_GUIDE,DESIGN}.md` no existen. Links cruzados *adentro* de los 4 archivos movidos están actualizados si referencian otros docs que también se mueven en commits posteriores.
  - **Verify**:
    ```bash
    ls docs/architecture/
    test ! -f docs/DATABASE.md && test ! -f docs/EVALUATOR_DATA.md \
      && test ! -f docs/SCHEMA_GENERATOR_GUIDE.md && test ! -f docs/DESIGN.md && echo OK
    ```
  - **Files**:
    - `mkdir -p docs/architecture`
    - `git mv docs/DATABASE.md docs/architecture/database.md`
    - `git mv docs/EVALUATOR_DATA.md docs/architecture/evaluator-data.md`
    - `git mv docs/SCHEMA_GENERATOR_GUIDE.md docs/architecture/schema-generator-guide.md`
    - `git mv docs/DESIGN.md docs/architecture/design.md`
    - Editar refs internas si las hay (`grep -n "docs/[A-Z]" docs/architecture/*.md` antes de commit).

---

- [ ] **D3 — `prompts/` (2 archivos)**
  - **Acceptance**: `docs/prompts/{prompts-live,prompt-engineering}.md` existen. Los 2 originales no.
  - **Verify**:
    ```bash
    ls docs/prompts/
    test ! -f docs/PROMPTS_LIVE.md && test ! -f docs/PROMPT_ENGINEERING.md && echo OK
    ```
  - **Files**:
    - `mkdir -p docs/prompts`
    - `git mv docs/PROMPTS_LIVE.md docs/prompts/prompts-live.md`
    - `git mv docs/PROMPT_ENGINEERING.md docs/prompts/prompt-engineering.md`
    - Editar refs internas si las hay.

---

- [ ] **D4 — `research/` (experiments + papers/)**
  - **Acceptance**: `docs/research/experiments.md` y `docs/research/papers/` (con todos los PDFs adentro) existen. `docs/EXPERIMENTS.md` y `docs/papers/` no existen.
  - **Verify**:
    ```bash
    ls docs/research/
    test ! -f docs/EXPERIMENTS.md && test ! -d docs/papers && echo OK
    ```
  - **Files**:
    - `mkdir -p docs/research`
    - `git mv docs/EXPERIMENTS.md docs/research/experiments.md`
    - `git mv docs/papers docs/research/papers`
    - Editar refs internas si las hay.

---

- [ ] **D5 — `operations/` + `process/` (4 items)**
  - **Acceptance**: `docs/operations/{admin-recovery,pre-prod-review}.md` y `docs/process/{carry-over.md, notes/}` existen. Los 3 originales + `docs/notes/` no existen en la raíz de `docs/`.
  - **Verify**:
    ```bash
    ls docs/operations/ docs/process/
    test ! -f docs/ADMIN_RECOVERY.md && test ! -f docs/PRE_PROD_REVIEW.md \
      && test ! -f docs/CARRY_OVER.md && test ! -d docs/notes && echo OK
    ```
  - **Files**:
    - `mkdir -p docs/operations docs/process`
    - `git mv docs/ADMIN_RECOVERY.md docs/operations/admin-recovery.md`
    - `git mv docs/PRE_PROD_REVIEW.md docs/operations/pre-prod-review.md`
    - `git mv docs/CARRY_OVER.md docs/process/carry-over.md`
    - `git mv docs/notes docs/process/notes`

---

- [ ] **D6 — `docs/README.md` (índice) + actualización masiva de refs cruzadas + carry-over closure**
  - **Acceptance**:
    - `docs/README.md` existe con tabla "tema → archivo" + descripción de cada bucket. Todos los links abren correctamente.
    - Grep guard de paths viejos: 0 matches en `CLAUDE.md`, `README.md`, `docs/` activos, `src/`, `tools/`, `tests/`, `frontend/` (los specs cerrados `docs/specs/2026-05-1[0-6]-*/` pueden conservar paths históricos).
    - `docs/process/carry-over.md` tiene entrada CO-6 cerrando esta tarea.
  - **Verify**:
    ```bash
    # ls limpio
    ls docs/
    # Esperado: README.md architecture/ operations/ process/ prompts/ research/ specs/

    # Grep guard
    grep -rn "docs/DATABASE\|docs/EVALUATOR_DATA\|docs/PROMPTS_LIVE\|docs/PROMPT_ENGINEERING\|docs/EXPERIMENTS\|docs/ADMIN_RECOVERY\|docs/PRE_PROD_REVIEW\|docs/SCHEMA_GENERATOR_GUIDE\|docs/DESIGN\|docs/CARRY_OVER\|docs/papers\|docs/notes" \
      CLAUDE.md README.md docs/ src/ tools/ tests/ frontend/ \
      | grep -v "docs/specs/2026-05-1[0-6]"
    # debe devolver 0

    # Sanidad: tests + lint siguen verdes (no se toca codigo, paranoia)
    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
    docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .
    ```
  - **Files**:
    - **Crear**: `docs/README.md` (índice navegable, ver template en plan.md).
    - **Editar** (referencias cruzadas):
      - `CLAUDE.md` — secciones "Decisiones de diseño vivas", "Trabajo pendiente cross-PR", "Estructura".
      - `README.md` (raíz) — si tiene refs a `docs/X.md`.
      - `docs/specs/*/spec.md` y `plan.md` activos — actualizar; cerrados se dejan.
      - Cualquier match adicional del grep.
    - **Editar**: `docs/process/carry-over.md` — agregar entrada CO-6:
      ```markdown
      ### ✅ CO-6 — Reestructurar docs/ por temas + kebab-case (cerrado: refactor/root-folder-cleanup)
      Spec: docs/specs/2026-05-17-docs-restructure/. 10 archivos sueltos -> 5 buckets
      (architecture/, prompts/, research/, operations/, process/). Todos en kebab-case.
      Index navegable en docs/README.md.
      ```

---

- [ ] **D7 — Actualizar body del PR #39 + push**
  - **Acceptance**: PR #39 tiene sección "Docs restructure" en el body apuntando al nuevo spec. Push hace visible los 6 commits.
  - **Verify**:
    ```bash
    git push
    gh pr view 39
    # El body debe mostrar la seccion nueva
    ```
  - **Files**: ninguno editado, solo `gh pr edit 39 --body "..."` + `git push`.

---

## Convenciones aplicables

- Conventional Commits sin `Co-Authored-By`.
- `git mv` (nunca `mv`).
- Si entre D2 y D5 algún commit deja un link cruzado roto **temporal** (porque el target se mueve después), está OK — D6 cierra todos.
- Si encuentro un `.md` suelto adicional no listado en D2-D5, **preguntar** antes de mover.

## Out of scope (recordatorio)

- Reescribir el contenido de los `.md` movidos (solo `git mv` + edits puntuales de paths).
- Tocar `docs/specs/` estructura.
- Cambiar el contenido de `docs/notes/` (solo se mueve la carpeta).
- Borrar archivos.
- Cualquier cambio en código (src/, tools/, frontend/, tests/) que no sea actualizar un path en un comentario o docstring.
