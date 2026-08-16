# Specs (spec-driven-development)

Carpeta donde viven los artefactos de la skill [`spec-driven-development`](../../.agents/skills/spec-driven-development/SKILL.md): un spec, plan y tasks por feature/refactor, en español.

## Convención

```
docs/specs/
  YYYY-MM-DD-<slug-de-la-rama>/
    spec.md       # FASE 1: objetivo, supuestos, alcance, criterios de exito
    plan.md       # FASE 2: descomposicion tecnica + orden + riesgos
    tasks.md      # FASE 3: tareas con acceptance + verificacion
    (notas.md)    # opcional: hallazgos durante implementacion
```

- **Una carpeta = una feature** (idealmente = una rama y un PR).
- El slug coincide con el sufijo de la rama: rama `feature/no-task/evaluator-public-hardening` → carpeta `2026-05-16-evaluator-public-hardening/`.
- La fecha es la del SPECIFY (creacion del spec), no la del merge.
- Los 3 archivos van **siempre en espaniol** (ver override de idioma en el SKILL.md).

## Por que carpeta y no archivos sueltos

Antes los specs vivian como `YYYY-MM-DD-slug.md`, `YYYY-MM-DD-slug.plan.md`, etc. Con varias features simultaneas la carpeta `docs/specs/` se llenaba de archivos sueltos y costaba ver que pertenece a que. Con una subcarpeta por feature:

- Los 3 artefactos de una misma feature quedan agrupados.
- Es facil ver el alcance: `ls docs/specs/` lista features, no archivos.
- Se pueden agregar notas extra (`notas.md`, `decisiones.md`) sin contaminar el namespace plano.

## Especs existentes

- [`2026-05-16-evaluator-public-hardening/`](./2026-05-16-evaluator-public-hardening/) — hardening pre-prod del flow publico (rate-limit, TrustedHost, mutex, FK SET NULL, TTL fingerprint).
- [`2026-06-05-fe-drop-api-legacy/`](./2026-06-05-fe-drop-api-legacy/) — eliminar `api.legacy.ts` + tipar respuestas con `response_model` (snake_case) end-to-end desde OpenAPI; PR por dominio + barrido legacy FE.
- [`2026-06-11-tailwind-cero-arbitrarios/`](./2026-06-11-tailwind-cero-arbitrarios/) — eliminar los ~1.200 arbitrary values de Tailwind (`text-[13px]`, `bg-[oklch(...)]`, `rounded-[6px]`...) migrando a tokens/escala + guardrail de lint anti-regresión. Entrega por tandas; PR1 = fundación (tokens `@theme` + guardrail + DESIGN.md).
- [`2026-06-11-comment-style-standard/`](./2026-06-11-comment-style-standard/) — estándar único de comentarios (separadores box-drawing `─` de dos niveles, docstrings/JSDoc, WHY-only) en `docs/process/comment-style.md` + barrido de todo `src/` y `frontend/src/`. Entrega en 2 fases; Fase A = SDD + doc + punteros.
- [`2026-06-13-modo2-planificacion-llm/`](./2026-06-13-modo2-planificacion-llm/) — rediseño del Modo 2: de schema determinístico + 1 llamada a **planificación con LLM** (2 llamadas: el LLM arma el Plot Schema → el LLM redacta el cuento). Schema persistido + ambas llamadas auditadas (columnas `planning_*`); retry + fallback determinístico.
