# Plan: reestructurar docs/ por temas + kebab-case

Plan técnico para implementar [`./spec.md`](./spec.md). Rama: `refactor/root-folder-cleanup` (la misma del cleanup anterior — se commitea encima).

## Enfoque general

1 PR (ya abierto, #39) extendido con **6 commits** chicos. Orden por blast radius creciente: primero los buckets sin referencias cruzadas frágiles, después los más linkeados, al final el índice + actualización masiva de refs.

Cada commit es self-contained: deja el repo en estado válido y `pytest` + `ruff` verdes (aunque acá nada de eso debería cambiar — solo es paranoia).

## Mapping definitivo

| Archivo viejo | Path nuevo |
|---|---|
| `docs/DATABASE.md` | `docs/architecture/database.md` |
| `docs/EVALUATOR_DATA.md` | `docs/architecture/evaluator-data.md` |
| `docs/SCHEMA_GENERATOR_GUIDE.md` | `docs/architecture/schema-generator-guide.md` |
| `docs/DESIGN.md` | `docs/architecture/design.md` |
| `docs/PROMPTS_LIVE.md` | `docs/prompts/prompts-live.md` |
| `docs/PROMPT_ENGINEERING.md` | `docs/prompts/prompt-engineering.md` |
| `docs/EXPERIMENTS.md` | `docs/research/experiments.md` |
| `docs/papers/` | `docs/research/papers/` |
| `docs/ADMIN_RECOVERY.md` | `docs/operations/admin-recovery.md` |
| `docs/PRE_PROD_REVIEW.md` | `docs/operations/pre-prod-review.md` |
| `docs/CARRY_OVER.md` | `docs/process/carry-over.md` |
| `docs/notes/` | `docs/process/notes/` |
| `docs/specs/` | `docs/specs/` (sin cambios) |

## Commits (6)

### C1 — `docs(specs)`: bundle SDD de esta tarea

- `git add docs/specs/2026-05-17-docs-restructure/{spec,plan,tasks}.md`
- Mensaje: `docs(specs): SDD para reestructurar docs/ por temas`

### C2 — `architecture/`

- `mkdir -p docs/architecture && git mv` los 4 archivos al nuevo path con kebab-case.
- Actualizar referencias en docs movidos (sólo *adentro* de los archivos movidos si referencian otros docs hermanos — ej. si DESIGN.md linkea DATABASE.md).
- Mensaje: `refactor(docs): mover architecture/ y normalizar a kebab-case`

### C3 — `prompts/`

- `mkdir -p docs/prompts && git mv` los 2 archivos.
- Mensaje: `refactor(docs): mover prompts/ y normalizar a kebab-case`

### C4 — `research/` (con papers/)

- `mkdir -p docs/research && git mv docs/EXPERIMENTS.md docs/research/experiments.md`.
- `git mv docs/papers docs/research/papers`.
- Mensaje: `refactor(docs): mover research/ (experiments + papers)`

### C5 — `operations/` + `process/`

- `mkdir -p docs/operations docs/process`.
- `git mv ADMIN_RECOVERY.md operations/admin-recovery.md` y `PRE_PROD_REVIEW.md operations/pre-prod-review.md`.
- `git mv CARRY_OVER.md process/carry-over.md` y `git mv notes process/notes`.
- Mensaje: `refactor(docs): mover operations/ + process/`

### C6 — `docs/README.md` (índice) + actualización masiva de referencias cruzadas

- Crear `docs/README.md` con tabla "tema → archivo + descripción breve".
- `grep -rn` paths viejos (ver lista en spec) y reemplazar **todos** en:
  - `CLAUDE.md`
  - `README.md` (raíz)
  - `docs/specs/*/spec.md` y `plan.md` que apunten a docs movidos (los que sean *activos*; los specs cerrados de features pasadas pueden conservar paths históricos como evidencia).
  - cualquier archivo bajo `src/`, `tools/`, `tests/`, `frontend/` que mencione `docs/X.md` (poco probable).
- Mensaje: `docs: indice de docs + actualizar refs cruzadas al nuevo layout`

## Archivos críticos a modificar (refs cruzadas conocidas)

Antes del C6, hay que correr este grep y procesar la salida:

```bash
grep -rn "docs/DATABASE\|docs/EVALUATOR_DATA\|docs/PROMPTS_LIVE\|docs/PROMPT_ENGINEERING\|docs/EXPERIMENTS\|docs/ADMIN_RECOVERY\|docs/PRE_PROD_REVIEW\|docs/SCHEMA_GENERATOR_GUIDE\|docs/DESIGN\|docs/CARRY_OVER\|docs/papers" \
  CLAUDE.md README.md docs/ src/ tools/ tests/ frontend/
```

Conocidos a priori (revisar al ejecutar):
- `CLAUDE.md` — sección "Decisiones de diseño vivas" referencia DATABASE.md, EVALUATOR_DATA.md, EXPERIMENTS.md, PROMPTS_LIVE.md, PROMPT_ENGINEERING.md.
- `CLAUDE.md` — sección "Trabajo pendiente cross-PR" referencia CARRY_OVER.md.
- `CLAUDE.md` — sección "Estructura" tiene línea `docs/notes/` y `docs/specs/`.
- `README.md` raíz — puede referenciar algunos.
- `docs/specs/2026-05-16-evaluator-public-hardening/` y otros specs activos pueden tener links a `EVALUATOR_DATA.md` o `PRE_PROD_REVIEW.md`.

Para los **specs cerrados/históricos**: dejar paths como están (son snapshot de cuándo se escribieron). Solo actualizar specs **activos** o que documenten algo vigente.

## `docs/README.md` propuesto

Estructura:

```markdown
# docs/

Documentación del proyecto. Punto de entrada — buscá el tema acá antes de
abrir archivos sueltos.

## Mapa

### architecture/ — Cómo está hecho el sistema
- [database.md](architecture/database.md) — Schema PostgreSQL + flujos de escritura.
- [evaluator-data.md](architecture/evaluator-data.md) — Qué guarda el flujo público.
- [schema-generator-guide.md](architecture/schema-generator-guide.md) — Plot Schema Generator.
- [design.md](architecture/design.md) — Design System del FE.

### prompts/ — Todo lo del LLM
- [prompts-live.md](prompts/prompts-live.md) — Snapshot actual de prompts enviados al modelo.
- [prompt-engineering.md](prompts/prompt-engineering.md) — Auditoría + plan de mejoras.

### research/ — Tesis
- [experiments.md](research/experiments.md) — Diseño experimental (12 experimentos).
- [papers/](research/papers/) — PDFs académicos de referencia.

### operations/ — Operar / runbooks
- [admin-recovery.md](operations/admin-recovery.md) — Cómo recuperar acceso admin.
- [pre-prod-review.md](operations/pre-prod-review.md) — Auditoría pre-deploy.

### process/ — Cómo trabajamos
- [carry-over.md](process/carry-over.md) — Trabajo pendiente cross-PR.
- [notes/](process/notes/) — Brainstorming suelto.

### specs/ — SDD por feature
Una carpeta por feature: `YYYY-MM-DD-<slug>/` con `spec.md`, `plan.md`, `tasks.md`.
Ver [specs/README.md](specs/README.md) para la convención.
```

## Verificación

Después de C6:

```bash
# 1. ls docs/ devuelve solo carpetas + README.md
ls docs/
# Esperado: README.md architecture/ operations/ process/ prompts/ research/ specs/

# 2. Grep guard: 0 matches (excepto specs viejos historicos)
grep -rn "docs/DATABASE\|docs/EVALUATOR_DATA\|docs/PROMPTS_LIVE\|docs/PROMPT_ENGINEERING\|docs/EXPERIMENTS\|docs/ADMIN_RECOVERY\|docs/PRE_PROD_REVIEW\|docs/SCHEMA_GENERATOR_GUIDE\|docs/DESIGN\|docs/CARRY_OVER\|docs/papers" \
  CLAUDE.md README.md docs/ src/ tools/ tests/ frontend/ \
  | grep -v "docs/specs/2026-05-1[0-6]"
# = 0 matches

# 3. Tests + lint siguen verdes (paranoia)
docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .

# 4. Smoke: abrir docs/README.md en GitHub post-push y clickear cada link.
```

## Riesgos

- **R1**: Un link cruzado dentro de un `.md` movido apunta a otro `.md` movido con el path viejo → queda roto.
  **Mitigación**: en cada commit C2..C5, grepear *adentro* de los archivos movidos por refs a otros docs/<NAME>.md y arreglarlas en el mismo commit. C6 cierra los que sobrevivan.

- **R2**: `docs/specs/*/spec.md` de features activas (ej. evaluator-public-hardening) referencian docs movidos. Cambiarlos rompe el contexto histórico del spec.
  **Mitigación**: política — specs activas se actualizan; specs cerradas se dejan como evidencia (paths viejos preservados). Hago el call por spec al encontrarlos.

- **R3**: Frontend o algún script tiene un link a `docs/X.md` que se muestra al usuario (tipo botón "ver docs").
  **Mitigación**: el grep en C6 incluye `frontend/`. Si aparece, fixear en C6.

- **R4**: GitHub renderiza wikilinks/anchors case-sensitive y algún link tipo `docs/DATABASE.md#schema-tablas` queda roto si la página cambia de nombre.
  **Mitigación**: el grep capturará la parte antes del `#`. Los anchors internos del archivo no cambian (kebab-case del título lo genera GitHub al mismo slug que antes — verificar manualmente los críticos: CLAUDE.md secciones que linkean directo).

## Salida esperada

- 6 commits nuevos encima del cleanup en la rama `refactor/root-folder-cleanup`.
- PR #39 actualizado con descripción extendida (sección "Docs restructure" agregada al body).
- `docs/CARRY_OVER.md` (ahora `docs/process/carry-over.md`) con entrada CO-6 cerrando esta tarea.
