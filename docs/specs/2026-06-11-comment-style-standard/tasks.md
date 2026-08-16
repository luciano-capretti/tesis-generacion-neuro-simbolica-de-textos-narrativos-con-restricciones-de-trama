# Tasks — Estandarización de comentarios (BE + FE)

## Fase A — SDD + doc (este commit)

- [x] **A1.** Crear rama `docs/comment-style-standard`.
- [x] **A2.** Escribir `docs/process/comment-style.md` (estándar + ejemplos BE/FE).
- [x] **A3.** Escribir artefactos SDD (`spec.md`, `plan.md`, `tasks.md`).
- [x] **A4.** Puntero en `CLAUDE.md` (link al doc, conservar resumen WHY).
- [x] **A5.** Puntero en `frontend/DESIGN.md` (sección "Comentarios").
- [ ] **A6.** Commit + push + PR contra `main`.
  - *Acceptance:* PR abierta, cuerpo referencia el spec; CI (si aplica) verde.

## Fase B — Barrido backend (`src/`)

- [ ] **B1.** `core/` — separadores box-drawing, podar docstrings triviales, traducir EN→ES.
- [ ] **B2.** `api/` (routers, middleware, dependencies).
- [ ] **B3.** `domains/auth/`.
- [ ] **B4.** `domains/stories/`.
- [ ] **B5.** `domains/evaluation/`.
- [ ] **B6.** `domains/admin/`.
- [ ] **B7.** `story_engine/` (excepto `aois/prompts.py`).
- [ ] **B8.** `llm/`.
- [ ] **B9.** `tools/` + `tests/` (secundario).
  - *Acceptance (cada tarea):* `git diff` solo-comentarios; `ruff check`/`format --check` limpios;
    `pytest tests/unit/` verde.

## Fase C — Barrido frontend (`frontend/src/`)

- [ ] **C1.** `api/` (client, queries, mutations, keys).
- [ ] **C2.** `hooks/`.
- [ ] **C3.** `context/` + `providers/`.
- [ ] **C4.** `components/` (excepto `ui/*` base; conservar customizaciones en `button`/`alert`).
- [ ] **C5.** `pages/`.
- [ ] **C6.** `lib/` + `schemas/`.
  - *Acceptance (cada tarea):* `git diff` solo-comentarios; `pnpm build` (tsc -b) verde.

## Cierre

- [ ] **Z1.** Verificación end-to-end completa (ruff + pytest + pnpm build).
- [ ] **Z2.** `docker compose up --build -d` y chequeo visual.
- [ ] **Z3.** Marcar en `docs/process/carry-over.md` lo que no entró (si algo).
