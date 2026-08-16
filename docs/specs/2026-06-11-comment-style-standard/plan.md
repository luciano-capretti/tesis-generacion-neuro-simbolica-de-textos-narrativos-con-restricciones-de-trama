# Plan — Estandarización de comentarios (BE + FE)

## Enfoque

El estándar vive en `docs/process/comment-style.md` (ya redactado en la Fase A). El trabajo
restante es **mecánico y de bajo riesgo**: aplicar ese estándar archivo por archivo, sin tocar
código ejecutable. Se entrega en un PR, en dos fases.

## Fase A — SDD + doc (este commit)

1. Rama `docs/comment-style-standard` desde `main`.
2. Artefactos SDD juntos en un commit: `spec.md`, `plan.md`, `tasks.md`.
3. `docs/process/comment-style.md` (estándar + ejemplos).
4. Punteros: `CLAUDE.md` (línea de comentarios → link al doc, conservando el resumen WHY) y
   `frontend/DESIGN.md` (sección "Comentarios" apuntando a la parte FE).
5. Commit (conventional, sin `Co-Authored-By`) + push + PR contra `main`.
6. **STOP**: revisar spec + doc en la PR antes de la Fase B.

## Fase B — Barrido (commits siguientes a la misma PR)

Orden por área para mantener cada commit revisable y poder verificar entre tandas.

**Backend** (`src/`):
`core/` → `api/` (routers, middleware, deps) → `domains/{auth,stories,evaluation,admin}` →
`story_engine/` (excepto `aois/prompts.py`) → `llm/`. Luego `tools/` y `tests/` (secundario).

**Frontend** (`frontend/src/`):
`api/` → `hooks/` → `context/` + `providers/` → `components/` (excepto `ui/*` base) → `pages/` →
`lib/` + `schemas/`.

Por archivo: separadores → box-drawing de dos niveles; borrar/achicar redundantes u oversized; traducir
inglés→español; podar docstrings triviales. No forzar separadores en archivos chicos.

## Riesgos y mitigación

- **Tocar código sin querer.** Mitigación: revisar `git diff` con lente "solo comentarios" antes
  de cada commit; correr la suite tras cada tanda.
- **Romper whitespace de prompts.** Mitigación: `aois/prompts.py` excluido explícitamente.
- **Diff masivo poco revisable.** Mitigación: commits por área, no un único commit gigante.
- **Banners desalineados.** Mitigación: regla simple (col 80) y verificación visual; ni ruff ni
  prettier reformatean comentarios.

## Verificación

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm `
  --entrypoint "" web ruff check .
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm `
  --entrypoint "" web ruff format --check .
docker compose exec web pytest tests/unit/ -q
cd frontend; pnpm build
docker compose up --build -d
```
