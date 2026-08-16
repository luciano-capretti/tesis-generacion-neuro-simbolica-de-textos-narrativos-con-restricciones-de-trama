# Spec — Estandarización de comentarios (BE + FE)

## Objetivo

Que el código del repo se lea "realmente legible": establecer un **estándar único de
comentarios** (separadores, docstrings, comentarios explicativos e inline) y alinear todo el
codebase a él. Hoy conviven varios estilos de separador sin convención escrita.

## Contexto / motivación

Veníamos de una limpieza de código (PR #147, Tailwind). Al revisar el estado de los comentarios:

- **BE** (135 `.py`): conviven separadores `# ---- X ----` (`evaluator_public.py`) y box-drawing
  `# ── X ──` (`schemas.py`). Buenos docstrings WHY ya existen (`rate_limit.py`, `enums.py`).
- **FE** (362 `.ts/.tsx`): JSDoc decente, separadores `// ─── X ───` solo en ~3% de los archivos.
  `DESIGN.md` no dice nada de comentarios.
- Casi **no hay comentarios "malos"** reales: es más *embellecer y estandarizar* que *limpiar*.

No existía un documento de convenciones; el único estándar escrito era una línea en `CLAUDE.md`.

## Alcance

**Incluye:**

- Un doc de convenciones: `docs/process/comment-style.md` (fuente de verdad, ejemplos BE y FE).
- Punteros al doc desde `CLAUDE.md` y `frontend/DESIGN.md`.
- Barrido de comentarios en todo `src/` y `frontend/src/`: normalizar separadores a box-drawing,
  borrar/achicar comentarios redundantes u oversized, traducir inglés→español, podar docstrings
  triviales.

**Excluye (no se toca):**

- `src/story_engine/aois/prompts.py` (whitespace de prompts).
- `frontend/src/components/ui/*` base de shadcn (sí las customizaciones nuestras).
- `frontend/src/types/api.gen.ts` (auto-generado).
- `**/*.stories.tsx` (Storybook).
- `alembic/versions/*` (migraciones autogeneradas).
- **Cualquier cambio de lógica/código ejecutable.** El barrido es solo-comentarios.

## Decisiones cerradas

1. **Separadores:** box-drawing `─` (U+2500) (`# ──`, `// ──`), dos niveles (banner MAYÚS +
   divisor Sentence case), `─` hasta la columna 80.
2. **Idioma:** español; traducir comentarios en inglés que se crucen al pasar.
3. **Doc:** `docs/process/comment-style.md` dedicado, linkeado desde CLAUDE.md y DESIGN.md.
4. **Entrega:** un PR. Fase A = SDD + doc (+ punteros). Fase B = barrido en commits siguientes.

## Supuestos

- ruff (BE) y prettier/tsc (FE) no reformatean texto ni largo de comentarios → los banners de
  ancho fijo son estables.
- El diff de la Fase B es revisable porque es solo-comentarios (`git diff` lo confirma).

## Criterios de éxito

- [ ] Existe `docs/process/comment-style.md` con el estándar completo y ejemplos BE/FE.
- [ ] `CLAUDE.md` y `frontend/DESIGN.md` apuntan al doc.
- [ ] Tras el barrido, los separadores del repo son box-drawing `─` y siguen el formato de dos niveles.
- [ ] No quedan docstrings triviales ni comentarios redundantes/oversized en las áreas barridas.
- [ ] Los comentarios en inglés de las áreas barridas están en español.
- [ ] `ruff check`/`ruff format --check`, `pytest tests/unit/` y `pnpm build` siguen verdes.
- [ ] El diff de la Fase B no toca código ejecutable (solo comentarios/docstrings/JSDoc).
