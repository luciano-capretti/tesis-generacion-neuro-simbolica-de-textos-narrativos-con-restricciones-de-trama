# Tasks: Toggle de género por personaje (FE → BE)

> Fase 3 (TASKS). Rama: `feat/fe-character-gender-toggle`. Basado en [`./plan.md`](./plan.md).
> Cada tarea ≤ 5 archivos, con acceptance + verify. Orden por dependencia.

**Kickoff (antes de implementar):** commitear `spec.md` + `plan.md` + `tasks.md` en UN
commit (`docs(specs): …`), `git push -u`, abrir PR draft contra `main`. Recién después,
implementar tarea por tarea. Cierre: `gh pr ready`.

Convención de verify (rápida): FE `cd frontend && pnpm build` (tsc+vite, autoritativo) y
`npx vitest run`; BE `docker compose exec web pytest tests/unit/story_engine -v`,
`ruff check/format`. Prettier sobre archivos FE tocados.

---

## Contrato (FE + BE) — habilita el resto

- [ ] **T1 · Tipos FE del campo `gender`.**
  - Acceptance: `export type CharacterGender = "m" | "f"`; `gender?: CharacterGender`
    (opcional) agregado a `PublicCharacterOverride`, `CharacterWithAttributesPayload`,
    `CharacterDescriptionPayload`. Nada deja de compilar.
  - Verify: `pnpm build`.
  - Files: `frontend/src/lib/api.legacy.ts`.

- [ ] **T2 · `Character` de dominio + defaults deseleccionados.**
  - Acceptance: `Character` gana `gender?: CharacterGender`; `INITIAL_CHARS`,
    `presetCharsToChars`, `linesToCharacters` y los helpers del flujo público dejan `gender`
    **undefined** (deseleccionado), sin setear valor.
  - Verify: `pnpm build`.
  - Files: `frontend/src/pages/Requerimiento/shared.ts`, `frontend/src/types/evaluator.ts`,
    `frontend/src/components/evaluator/helpers.ts`, `frontend/src/hooks/useEvaluatorFlow.ts`.

- [ ] **T3 · Zod de Evaluadores.**
  - Acceptance: el schema del fieldarray `chars` gana `gender: z.enum(["m","f"]).optional()`;
    los `setValue("chars", …)` (presets, restore) no fuerzan género. `pnpm build` limpio.
  - Verify: `pnpm build`.
  - Files: `frontend/src/pages/Evaluadores/index.tsx`.

## UI del toggle

- [ ] **T4 · Extensión mínima de `SegmentedToggle` (`ariaLabel` por opción).**
  - Acceptance: `SegmentedOption` gana `ariaLabel?: string`; el item usa
    `opt.ariaLabel ?? (typeof opt.label === "string" ? opt.label : opt.value)`. Retro-compatible:
    usos existentes (SegmentedToggle en otros lados) sin cambios de comportamiento.
  - Verify: `pnpm build` + `npx vitest run` (si hay test del componente).
  - Files: `frontend/src/components/SegmentedToggle.tsx`.

- [ ] **T5 · `GenderToggle` + i18n.**
  - Acceptance: nuevo `GenderToggle` (wrapper de `SegmentedToggle`) con íconos ♂/♀
    (`aria-hidden`) + `ariaLabel` i18n por opción y `aria-label` de grupo. Soporta
    `value={gender ?? ""}` (deseleccionado = sin highlight). Claves `character.genderLabel`,
    `character.gender.m`, `character.gender.f` en es+en.
  - Verify: `pnpm build` + `npx vitest run`.
  - Files: `frontend/src/components/GenderToggle.tsx` (nuevo),
    `frontend/src/locales/es.json`, `frontend/src/locales/en.json`.

- [ ] **T6 · Toggle en `CharacterBlock` (Requerimiento + Evaluadores).**
  - Acceptance: `CharacterBlock` recibe `gender?`/`onGenderChange?` y renderiza el
    `GenderToggle` en `pc-head` (junto al ★), sin romper el layout. `CharactersStep` y
    Evaluadores pasan `gender`/`onGenderChange` desde su estado. Visual consistente con DS.
  - Verify: `pnpm build` + smoke headed (card de Requerimiento modo 3/4 y Evaluadores).
  - Files: `frontend/src/components/CharacterBlock.tsx`,
    `frontend/src/pages/Requerimiento/parts/CharactersStep.tsx`,
    `frontend/src/pages/Evaluadores/index.tsx`.

- [ ] **T7 · Toggle en `CharacterEditor` (evaluador público).**
  - Acceptance: el `GenderToggle` aparece en el header de cada card del `CharacterEditor`
    (zona top-right, donde el numeral romano) **sin encimarse** con el numeral; layout ajustado.
  - Verify: `pnpm build` + smoke headed en `/`.
  - Files: `frontend/src/pages/EvaluatorApp.tsx`.

## Wiring del payload (FE → BE)

- [ ] **T8 · `buildStoryPayload` + `characters_override` mandan `gender`.**
  - Acceptance: en modos 3/4, `character_descriptions`/`character_attributes` incluyen `gender`
    **solo si está seleccionado** (omiten si undefined). `characters_override` (público) idem.
    Modo 2 sin cambios.
  - Verify: `pnpm build` + `npx vitest run` (tests de payload, ver T12).
  - Files: `frontend/src/pages/Requerimiento/shared.ts`,
    `frontend/src/hooks/useEvaluatorFlow.ts` (o donde se arma `characters_override`).

## Backend

- [ ] **T9 · Schema público + mapeo en `pairs.py`.**
  - Acceptance: `PublicCharacterIn` gana `gender: Literal["m","f","x"] | None = None`.
    `_build_request_for_pair_mode()` pasa `gender=c.get("gender")` al construir
    `CharacterDescriptionSchema` (mode 3) y `CharacterWithAttributesSchema` (mode 4). Ausente
    → el assigner infiere (fallback). Mode 0 sin cambios.
  - Verify: `py_compile` + `ruff check/format` + `pytest` (test de par público, ver T11).
  - Files: `src/domains/evaluation/schemas.py`,
    `src/domains/stories/services/story/pairs.py`.

- [ ] **T10 · Propagación de `gender` en `modes.py`.**
  - Acceptance: **Mode 4** construye `Character(..., gender=char.gender)` (hoy omitido) →
    `c.gender or infer_gender` lo respeta. **Mode 3** deja de ignorar `desc.gender`: el género
    explícito de `character_descriptions` llega a `character_genders` con fallback
    `infer_gender(name)` cuando es `None`. El resto de `story_engine` (grammar, text_generator,
    character_assigner) **no se toca**.
  - Verify: `py_compile` + `ruff` + `pytest tests/unit/story_engine -v`.
  - Files: `src/story_engine/modes/modes.py`.

## Tests

- [ ] **T11 · Tests BE (override gana, fallback intacto).**
  - Acceptance: nuevos tests — género explícito (`gender="f"` con nombre masculino p. ej.
    "Bruno") produce concordancia femenina **sin** pasar por `infer_gender`, en modo 3, modo 4
    y par público. Tests existentes de inferencia **siguen verdes** (fallback). Ajustar solo
    los que rompan por la nueva propagación.
  - Verify: `pytest tests/unit/story_engine -v` (y el módulo de pairs si aplica).
  - Files: `tests/unit/story_engine/…` (+ `tests/unit/stories/…` si el par público vive ahí).

- [ ] **T12 · Tests FE (vitest).**
  - Acceptance: `GenderToggle` arranca deseleccionado (sin highlight), al click emite
    `"m"/"f"`. `buildStoryPayload` incluye `gender` en modos 3/4 solo si seleccionado; lo omite
    si no.
  - Verify: `npx vitest run`.
  - Files: `frontend/src/components/GenderToggle.test.tsx` (nuevo),
    `frontend/src/pages/Requerimiento/shared.test.ts` (nuevo o existente).

## Cierre

- [ ] **T13 · Verificación integral + smoke headed.**
  - Acceptance: `pnpm build` limpio, `vitest` verde, `pytest tests/unit/story_engine` verde,
    `ruff` limpio. Smoke headed (`:8000`): togglear femenino en una card de cada flujo (3/4 +
    público) → payload con `gender:"f"`; deseleccionado → campo ausente.
  - Verify: los comandos de arriba + recorrido headed.
  - Files: — (verificación).

- [ ] **T14 · Commit skills/agentes (chore, mismo PR).**
  - Acceptance: `.agents/skills/playwright-cli/`, `.claude/skills/playwright-cli/` y
    `skills-lock.json` commiteados (`chore: …`). `.agents/` versionada (no al `.gitignore`).
  - Verify: `git status` limpio tras el commit.
  - Files: `.agents/skills/playwright-cli/**`, `.claude/skills/playwright-cli/**`,
    `skills-lock.json`.

---

### Orden de ejecución

T1 → T2 → T3 (contrato FE) ‖ T9/T10 (BE, independiente). Luego T4 → T5 → T6 → T7 (UI).
Luego T8 (wiring). T11/T12 (tests) junto a sus fases. Cierre T13 → T14.
