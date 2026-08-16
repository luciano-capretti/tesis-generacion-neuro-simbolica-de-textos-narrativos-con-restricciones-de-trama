# Spec: reestructurar docs/ por temas + kebab-case

## Objetivo

`docs/` hoy tiene **10 archivos `.md` sueltos** en la raíz + 3 carpetas (`notes/`, `papers/`, `specs/`). El nivel raíz mezcla cosas de naturaleza distinta (referencia técnica, prompts del LLM, metodología de tesis, runbooks, proceso) y no hay un punto de entrada que diga "qué hay acá y dónde buscar".

Outcome: agrupar los 10 archivos en **5 buckets por tema**, renombrar todos a **kebab-case**, agregar un `docs/README.md` que sirva de índice navegable.

Después del PR, `ls docs/` muestra solo carpetas + el README de índice. Cero archivos `.md` sueltos en la raíz de `docs/` (excepto el índice).

## Supuestos

1. Los nombres de archivo `SCREAMING_CASE.md` están referenciados desde `CLAUDE.md`, `README.md` raíz, y desde los `spec.md` de varias features bajo `docs/specs/`. Hay que grepear y actualizar **todas** las referencias en el commit del rename.
2. `docs/notes/` y `docs/specs/` se quedan **igual** — ya están organizadas.
3. `docs/papers/` se mueve adentro de `docs/research/` (los PDFs viajan con `git mv`, conservan historia).
4. No hay automatización externa (CI ajeno, herramienta de docs) que dependa de los paths actuales — todo lo que referencia esos paths está en este repo.
5. La rama es la misma que el cleanup de carpetas (`refactor/root-folder-cleanup`, PR #39 todavía abierto). Este trabajo se commitea encima.
6. El SDD propio de esta tarea vive en `docs/specs/2026-05-17-docs-restructure/`. NO se toca el SDD del cleanup anterior (`2026-05-17-root-folder-cleanup/`).

## Stack

Sin cambios. Solo `git mv` + edits de Markdown.

## Comandos

Sin cambios. Solo se agregan 2 verificaciones manuales en el flow:

```bash
# Grep guard: ningun path viejo sobrevive (excepto en docs/specs/ historicos).
grep -rn "docs/DATABASE\|docs/EVALUATOR_DATA\|docs/PROMPTS_LIVE\|docs/PROMPT_ENGINEERING\|docs/EXPERIMENTS\|docs/ADMIN_RECOVERY\|docs/PRE_PROD_REVIEW\|docs/SCHEMA_GENERATOR_GUIDE\|docs/DESIGN\|docs/CARRY_OVER\|docs/papers" \
  CLAUDE.md README.md docs/ src/ tools/ tests/ frontend/ \
  | grep -v "docs/specs/2026-05-1"
# debe devolver 0 matches (los specs viejos pueden conservar historia)
```

## Estructura del proyecto

**Antes:**

```
docs/
  ADMIN_RECOVERY.md
  CARRY_OVER.md
  DATABASE.md
  DESIGN.md
  EVALUATOR_DATA.md
  EXPERIMENTS.md
  PRE_PROD_REVIEW.md
  PROMPTS_LIVE.md
  PROMPT_ENGINEERING.md
  SCHEMA_GENERATOR_GUIDE.md
  notes/
  papers/
  specs/
```

**Después:**

```
docs/
  README.md                          ← NUEVO: índice tema → archivo

  architecture/                      Cómo está hecho el sistema
    database.md                      ex DATABASE.md
    evaluator-data.md                ex EVALUATOR_DATA.md
    schema-generator-guide.md        ex SCHEMA_GENERATOR_GUIDE.md
    design.md                        ex DESIGN.md (design system FE)

  prompts/                           Todo lo del LLM
    prompts-live.md                  ex PROMPTS_LIVE.md
    prompt-engineering.md            ex PROMPT_ENGINEERING.md

  research/                          Tesis (metodología + referencias)
    experiments.md                   ex EXPERIMENTS.md
    papers/                          PDFs (sin cambios internos)

  operations/                        Runbooks + auditorías de despliegue
    admin-recovery.md                ex ADMIN_RECOVERY.md
    pre-prod-review.md               ex PRE_PROD_REVIEW.md

  process/                           Cómo trabajamos (cross-PR)
    carry-over.md                    ex CARRY_OVER.md
    notes/                           sin cambios

  specs/                             SDD por feature (sin cambios)
```

## Estilo de código

- **Naming**: kebab-case en todos los `.md` movidos (`database.md`, no `DATABASE.md`).
- **`git mv`** siempre — preservar history.
- **Links cruzados**: actualizar **todas** las referencias en el mismo commit que mueve los archivos. Cero commits con links rotos.
- `docs/README.md`: tabla "tema → archivo" + breve descripción de cada bucket; markdown estándar, links relativos.

## Estrategia de testing

- Smoke navegación: abrir el nuevo `docs/README.md` en GitHub (post-push) y clickear cada link.
- Grep guard (en Comandos): 0 matches a paths viejos en código + docs activas.
- `pytest tests/unit/` sigue verde (no se toca código).
- `ruff check .` sigue verde (no se toca código).

## Límites

- **Siempre:**
  - `git mv` para preservar history.
  - Actualizar referencias cruzadas en el mismo commit que mueve cada bucket.
  - Pedir OK al usuario después de cada fase SDD (SPECIFY → PLAN → TASKS → IMPLEMENT).
  - Kebab-case en todos los nombres nuevos.

- **Preguntar primero:**
  - Si algún `docs/specs/*/spec.md` tiene un link cruzado raro que no se mapea limpio al rename.
  - Si encuentro un MD suelto adicional no listado acá.
  - Si quiere reorganizar contenido **adentro** de algún archivo (default: NO — solo se mueve, no se reescribe).

- **Nunca:**
  - Reescribir el contenido de los `.md` movidos (solo `git mv` + edits puntuales de paths internos).
  - Tocar `docs/specs/` (estructura).
  - Tocar `docs/notes/` (estructura, ya organizado en el cleanup anterior).
  - Borrar archivos.
  - Mergear sin OK explícito del usuario.
  - Agregar trailer `Co-Authored-By`.

## Criterios de éxito

1. `ls docs/` muestra exactamente: `README.md`, `architecture/`, `prompts/`, `research/`, `operations/`, `process/`, `specs/`. Cero `.md` sueltos extra.
2. `ls docs/architecture/ docs/prompts/ docs/research/ docs/operations/ docs/process/` muestra los archivos esperados en kebab-case.
3. Grep guard de paths viejos: 0 matches en `CLAUDE.md`, `README.md`, `docs/` (excepto specs históricos), `src/`, `tools/`, `tests/`, `frontend/`.
4. `docs/README.md` tiene tabla "tema → archivo" con **todos** los archivos linkados; clickear cada link en GitHub abre el archivo correcto.
5. `pytest tests/unit/` pasa 100%.
6. `ruff check .` pasa limpio.
7. PR `refactor/root-folder-cleanup` (#39) actualizado con los nuevos commits + link al spec/plan/tasks de esta carpeta en el body.

## Preguntas abiertas

Ninguna pendiente — las 3 decisiones se cerraron antes del SPECIFY:
- Misma rama (`refactor/root-folder-cleanup`, encima del cleanup).
- Buckets aprobados (`architecture/`, `prompts/`, `research/`, `operations/`, `process/`).
- Kebab-case en todos los renames.
