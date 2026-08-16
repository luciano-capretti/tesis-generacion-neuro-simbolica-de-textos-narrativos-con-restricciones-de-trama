# Plan: Toggle de género por personaje (FE → BE)

> Fase 2 (PLAN). Rama: `feat/fe-character-gender-toggle`. Basado en [`./spec.md`](./spec.md).

## Decisiones resueltas

- **Modo 2:** se muestra el toggle pero no se transmite; el BE infiere por nombre como hoy.
- **Toggle:** reusar `SegmentedToggle` envuelto en `GenderToggle`; íconos ♂/♀ con `ariaLabel` i18n.
- **Inicio deseleccionado** en todo origen de cards (no masculino).
- **`infer_gender` se MANTIENE como fallback**: solo se usa cuando no llega género del FE.
  Cuando el FE manda `m`/`f`, ese gana (modos 3/4 dejan de inferir en ese caso).
- **Contrato del campo:** `gender?: "m" | "f"` **opcional** en FE (ausente = deseleccionado).
  BE acepta `"m"|"f"|"x"|None`; `None` → fallback `infer_gender`; `x` → `"m"`.

## Componentes y dependencias

```
        ┌─ Contrato (tipos/schemas, FE+BE) ─┐
        │                                   │
        ▼                                   ▼
  Fase A: Backend                     Fase B: Frontend tipos+estado
  (consumir gender,                   (Character.gender, payloads,
   eliminar infer_gender)              defaults, Zod)
        │                                   │
        │                                   ▼
        │                             Fase C: UI (GenderToggle + cards)
        │                                   │
        ▼                                   ▼
        └──────────► Fase D: Wiring de payload (FE→BE) ◄────────┘
                              │
                              ▼
                     Fase E: Tests + smoke headed
```

Fases A y B/C son **paralelizables** (distinto stack, contrato ya acordado). D depende de B.
E cierra.

---

## Fase A — Backend: respetar género explícito; inferencia como fallback

**A1. NO tocar la heurística.** `src/story_engine/aois/grammar.py`
- `infer_gender()` (271-283) y `NAMES_TO_GENDER` (217-268) **se mantienen**.
- `_effective_gender(h)` (383-396) queda como está (ya hace `m/f` directo, `None` → `infer_gender`,
  `x` → `m`). Sin cambios.

**A2. Text generator.** `src/story_engine/aois/text_generator.py`
- **Sin cambios**: `gender_lookup.get(name) or infer_gender(name)` ya es el fallback deseado.

**A3. Character assigner.** `src/story_engine/aois/character_assigner.py`
- Path random (159) `{name: infer_gender(name) ...}` y path attrs (281) `c.gender or infer_gender(c.name)`
  **ya implementan** "explícito gana, si no infiere". **Sin cambios** salvo que A4 requiera
  rutear modo 3 por el path de attrs.

**A4. Propagación por modo (lo único que cambia en story_engine).** `src/story_engine/modes/modes.py`
- **Mode 4** (≈262-275): agregar `gender=char.gender` al construir `Character(...)` (hoy
  omitido). Así `c.gender or infer_gender` (281) respeta el explícito.
- **Mode 3** (≈196-200): hoy usa `assign_character_names` (path random → siempre infiere, ignora
  el `gender` de las descriptions). Hacer que el género explícito de `character_descriptions`
  llegue a `character_genders` con fallback a `infer_gender` cuando es `None` (opción de menor
  blast-radius: poblar el side-channel desde las descriptions respetando `desc.gender or infer_gender(name)`).

**A5. Par público.** `src/domains/evaluation/schemas.py` + `src/domains/stories/services/story/pairs.py`
- `PublicCharacterIn` (37-40): agregar `gender: Literal["m","f","x"] | None = None`.
- `_build_request_for_pair_mode()`:
  - Mode 3 (≈162): `CharacterDescriptionSchema(..., gender=c.get("gender"))`.
  - Mode 4 (≈180): `CharacterWithAttributesSchema(..., gender=c.get("gender"))`.
  - Mode 0 (≈123): mergea al texto del plot → no transporta género (infiere, consistente con modo 2).
  - `gender` ausente/`None` → el assigner infiere (fallback intacto).

**A6. Schemas story_engine** (`src/story_engine/aois/schemas.py`): `gender` ya existe en
`CharacterWithAttributesSchema`/`CharacterDescriptionSchema` con default `None`. **Sin cambios**
(el `None` → fallback es justo el contrato). El `StoryRequest` no necesita campo nuevo.

> **Checkpoint A:** `pytest tests/unit/story_engine -v` (tests de inferencia preservados +
> nuevos de override, ver Fase E), `ruff check/format`, `py_compile` de los archivos tocados.

---

## Fase B — Frontend: tipos, estado y defaults

**B1. Tipos de payload.** `frontend/src/lib/api.legacy.ts`
- `export type CharacterGender = "m" | "f";`
- Agregar `gender?: CharacterGender` (**opcional**) a `PublicCharacterOverride`,
  `CharacterWithAttributesPayload`, `CharacterDescriptionPayload`.

**B2. Tipo de dominio FE + defaults.** `frontend/src/pages/Requerimiento/shared.ts`
- `Character` gana `gender?: CharacterGender`.
- `INITIAL_CHARS`, `presetCharsToChars`, `linesToCharacters`, y el "agregar personaje" →
  `gender` **undefined** (deseleccionado), no se setea valor.

**B3. Estado del flujo público.** `frontend/src/types/evaluator.ts` +
`frontend/src/components/evaluator/helpers.ts` + `frontend/src/hooks/useEvaluatorFlow.ts`
- `presetToOverrides`/`presetCharsToChars`: `gender` undefined (no setear).

**B4. Zod de Evaluadores.** `frontend/src/pages/Evaluadores/index.tsx`
- El schema del fieldarray `chars` gana `gender` opcional (`z.enum(["m","f"]).optional()`),
  default sin valor; los `setValue("chars", ...)` (presets, restore) no fuerzan género.

> **Checkpoint B:** `pnpm build` (tsc) limpio con el campo opcional en todos los call-sites.

---

## Fase C — Frontend: UI del toggle

> **Pivote (decisión del usuario durante IMPLEMENT):** el toggle pinta **azul (m) /
> rosado (f) por opción** y reemplaza el numeral romano del `CharacterEditor`. El
> `SegmentedToggle` solo pinta un pill color-ink (un único color), así que NO sirve para
> color por opción. El `GenderToggle` se arma directo sobre `ToggleGroup` (Radix, la misma
> base que usa `SegmentedToggle`) y se estila por item. **No se extiende `SegmentedToggle`**
> (la extensión `ariaLabel` que se había hecho se revirtió).

**C1. Tokens de color de género.** `frontend/src/index.css` (`@theme`)
- `--color-gender-m`/`-soft` (azul) y `--color-gender-f`/`-soft` (rosado), oklch. Centralizados
  para no dispersar literales en el JSX.

**C2. `GenderToggle`.** Nuevo `frontend/src/components/GenderToggle.tsx`
- Sobre `ToggleGroup`/`ToggleGroupItem` (`type="single"`), dos items ♂/♀ con `aria-label`
  i18n. `value={gender ?? ""}` → deseleccionado = ningún item en `data-state=on`. `onChange`
  solo emite `"m"|"f"`.
- Estilo: deseleccionado = tinte del color al ~45% (faded); seleccionado = `border` +
  `bg-*-soft` + **ícono en el color del género** (`data-[state=on]:text-[var(--color-gender-X)]`,
  que pisa el `text-accent-foreground` que mete `toggleVariants`) + `opacity-100`.

**C3. `CharacterBlock`** (Requerimiento + Evaluadores). `frontend/src/components/CharacterBlock.tsx`
- Props `gender` + `onGenderChange`. Render del `GenderToggle` en `pc-head` (junto a ★).
- `CharactersStep` y Evaluadores pasan `gender`/`onGenderChange`.

**C4. `CharacterEditor`** (público). `frontend/src/pages/EvaluatorApp.tsx`
- **Se elimina el numeral romano** (i./ii./iii.) y el `GenderToggle` ocupa su lugar
  (absolute top-right). Se agrega `pr-14` al label del nombre para que no se encime.

**C5. i18n.** `frontend/src/locales/{es,en}.json`
- `character.genderLabel`, `character.gender.m`, `character.gender.f` (es+en).

> **Checkpoint C:** `pnpm build` limpio + revisión visual headed de las 3 cards.

---

## Fase D — Wiring del payload FE→BE

**D1. `buildStoryPayload`.** `frontend/src/pages/Requerimiento/shared.ts`
- Mode 3 (≈194): `character_descriptions` incluye `gender` **solo si `c.gender` está set**
  (omitir/`undefined` si deseleccionado).
- Mode 4 (≈198/206): `character_attributes` incluye `gender` solo si está set.
- Mode 2: sin cambios (no transporta género — decisión).

**D2. Par público.** `frontend/src/hooks/useEvaluatorFlow.ts` (o donde se arma `characters_override`)
- `characters_override` incluye `gender` por personaje **solo si está set**.

> **Checkpoint D:** smoke headed — togglear femenino y verificar en Network que el payload
> sale con `gender:"f"`; dejar deseleccionado y verificar que el campo **no** viaja (modos 3/4).

---

## Fase E — Tests + smoke

**E1. BE pytest** (`tests/unit/story_engine/`)
- **Preservar** los tests de inferencia (fallback intacto: `"Aurelia" → "f"` sin gender).
  Solo ajustar los que rompan por el cambio de propagación en modos 3/4.
- Nuevos: género **explícito** de `CharacterDescriptionSchema`/`CharacterWithAttributesSchema`
  llega a `character_genders` y a la concordancia (`interactiva_oracion`, `verbo` femenino)
  **sin** pasar por `infer_gender` (p. ej. nombre masculino "Bruno" + `gender="f"` → femenino).
- Test del par público: `gender` del override se mapea a los schemas (mode 3/4); ausente → infiere.

**E2. FE vitest**
- `buildStoryPayload` incluye `gender` en modes 3/4 **solo cuando está seleccionado**; lo omite
  si deseleccionado.
- `GenderToggle` arranca deseleccionado (sin highlight), cambia el valor y dispara `onChange`.

**E3. Smoke headed** (playwright-cli headed sobre `:8000`): togglear género en una card de
cada flujo, confirmar payload.

---

## Commit de skills/agentes (paralelo, mismo PR)

Pedido explícito del usuario: commitear `.agents/skills/playwright-cli/`,
`.claude/skills/playwright-cli/` y `skills-lock.json` en este PR (commit `chore` separado).
`.agents/` va versionada (no al `.gitignore`).

---

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Cambio de propagación en modos 3/4 rompe algún test | Ajustar solo esos en Fase E; el fallback `infer_gender` se mantiene, así que el grueso de tests de inferencia sigue válido (riesgo bajo). |
| `SegmentedToggle` (h-9, rounded-full) encima del numeral romano del CharacterEditor | Validar layout en C4; si encima, reubicar dentro del header de la card sin overlap. |
| Toggle deseleccionado: que `SegmentedToggle` no rompa con value `""` | Verificado: `measure()` devuelve rect null → no highlight. Test en E2. |
| a11y: ícono sin nombre accesible | `ariaLabel` por opción (C1) + `aria-hidden` en el glifo. |
| Mode 3 hoy no propaga gender al side-channel (ignora `desc.gender`) | Resuelto explícitamente en A4 (no asumir que "el schema ya tiene el campo" alcanza). |
| Modo 2 muestra toggle pero no lo transmite | Aceptado ("no te preocupes por modo 2"); el estado se mantiene pero no viaja → infiere. Documentar. |

## Orden de implementación sugerido

1. Contrato BE (A5 schema field) + FE tipos (B1) — acuerdan el campo.
2. Fase A (resto) ‖ Fase B/C (FE).
3. Fase D (wiring).
4. Fase E (tests + smoke).
5. Commit skills/agentes.
