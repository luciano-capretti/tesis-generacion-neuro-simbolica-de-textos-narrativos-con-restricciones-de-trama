# Spec: Toggle de género por personaje (FE → BE)

> Fase 1 (SPECIFY). Rama: `feat/fe-character-gender-toggle`. Fecha: 2026-05-25.
> Sigue [`docs/specs/README.md`](../README.md). Plan y tasks: [`./plan.md`](./plan.md), [`./tasks.md`](./tasks.md).

## Objetivo

Hoy el género gramatical (masculino/femenino) de cada personaje lo **decide el backend**
infiriéndolo del nombre (`infer_gender`: diccionario de ~40 nombres + heurística
"termina en *a* → femenino"). Es frágil (nombres ambiguos, extranjeros, inventados por
el LLM) y opaco para quien arma el pedido.

Queremos **dar el control al usuario en el frontend**: cada card de personaje expone un
**toggle masculino/femenino** que arranca **deseleccionado**. Cuando el usuario elige, ese
género viaja explícito del FE al BE y **manda** (modos 3/4 dejan de inferir en ese caso).
Cuando el usuario **no elige** (toggle deseleccionado, modo 2, o presets sin override), el
BE cae en la inferencia por nombre actual (`infer_gender`) como **fallback** — la lógica que
ya tenemos.

**User story:** como evaluador/usuario que arma un pedido de cuento, quiero indicar el
género de cada personaje con un toggle, para que el cuento generado concuerde
gramaticalmente (artículos, verbos, participios) con lo que yo decidí; y si no lo indico,
que el sistema siga adivinando por el nombre como hasta ahora.

**Alcance (3 flujos con edición de personajes):**
1. **Evaluador público** (`/`) — `CharacterEditor` en `EvaluatorApp.tsx` (cards con numeral romano, el lugar de la imagen de referencia).
2. **Requerimiento** (`/requerimiento`) — `CharacterBlock` vía `CharactersStep` (visible en modos 2/3/4).
3. **Evaluadores** (`/evaluadores`) — mismo `CharacterBlock` (comparte el tipo `Character`).

## Supuestos

Confirmar antes de avanzar a PLAN:

1. **Binario m/f.** El toggle ofrece solo masculino/femenino (la imagen muestra dos
   opciones). El backend soporta además `"x"`, pero no lo exponemos en el FE; el campo
   que viaja es `"m" | "f"` (o ausente cuando está deseleccionado).
2. **Inicio deseleccionado.** El toggle arranca sin selección (ni m ni f), en todo origen de
   card (inicial, preset, "agregar personaje"). El usuario elige cuando quiere fijar el
   género; si lo deja deseleccionado, **no se envía** género para ese personaje. (Una vez
   elegido m/f, no hace falta poder volver a "ninguno" — comportamiento natural del toggle.)
3. **`infer_gender` se MANTIENE como fallback.** Solo se usa cuando el FE no manda género
   (toggle deseleccionado, modo 2, presets sin override). Si el FE manda `"m"`/`"f"`, ese
   gana y **no** se infiere. No se borra `infer_gender`/`NAMES_TO_GENDER`.
4. **El género es un atributo más (opcional) del personaje**, no de la request global: cada
   personaje lleva el suyo (o ninguno).
5. **Modo 2 (Kautz): se muestra el toggle pero no se transmite.** Hoy `buildStoryPayload`
   manda en modo 2 solo `characters: string[]` (nombres planos), que no transporta género.
   No se agrega canal nuevo (decisión del usuario: "no te preocupes por el modo 2"); en modo
   2 el BE infiere por nombre como hasta ahora. Modos 3 y 4 sí transmiten (`character_descriptions`/
   `character_attributes`, schemas que ya tienen campo `gender`).
6. **No se rediseñan las cards**: solo se agrega el control de género respetando la estética
   actual (tokens del DS, sin paleta cruda). El `GenderToggle` se arma sobre `ToggleGroup`
   (Radix) con tokens de color de género centralizados en `index.css`. (En el evaluador, el
   toggle reemplaza al numeral romano por pedido del usuario.)
7. **Comportamiento por defecto preservado:** como el toggle arranca deseleccionado y el
   fallback se mantiene, el comportamiento actual de concordancia (incluidos presets como
   "Aurelia" → femenino) **no cambia** salvo que el usuario elija explícitamente.

## Stack

- **Frontend:** React 19 + Vite + TypeScript, Tailwind v4 (tokens en `index.css`),
  react-i18next (es/en), react-hook-form + Zod (Evaluadores/Requerimiento), TanStack Query.
  Tests: Vitest + Testing Library.
- **Backend:** Python (FastAPI + Pydantic), `story_engine` puro (sin FastAPI/DB) para la
  gramática y la asignación de personajes. Tests: pytest (DB ephemeral) + mypy en canarios.

## Comandos

```bash
# FE: type-check + build (autoritativo) y tests
cd frontend && pnpm build            # tsc -b && vite build
cd frontend && npx vitest run
cd frontend && npx prettier --write <archivos tocados>

# BE: compile / lint / tests / types
docker compose exec -e PYTHONPATH=/app web python -m py_compile <archivo.py>
docker compose exec web ruff check . && docker compose exec web ruff format .
docker compose exec web pytest tests/unit/story_engine/ -v
docker compose exec web mypy --config-file mypy.ini src/story_engine   # si aplica al canario

# App levantada para smoke headed
docker compose up --build           # build sirve FE en :8000
```

## Estructura del proyecto

Archivos involucrados (verificados):

```
frontend/src/
  lib/api.legacy.ts                 # tipos de payload: PublicCharacterOverride,
                                     #   CharacterWithAttributesPayload, CharacterDescriptionPayload,
                                     #   StoryRequestPayload, PublicPairCreatePayload  → agregar gender
  components/CharacterBlock.tsx      # card de Requerimiento/Evaluadores → agregar toggle
  components/SegmentedToggle.tsx     # candidato a reusar para el control m/f
  pages/EvaluatorApp.tsx             # CharacterEditor (cards públicas) → agregar toggle (top-right)
  pages/Requerimiento/shared.ts      # tipo Character + buildStoryPayload → agregar gender + propagar
  pages/Requerimiento/parts/CharactersStep.tsx
  pages/Evaluadores/index.tsx        # fieldarray "chars" (RHF) → agregar gender al schema Zod
  types/evaluator.ts                 # tipos del flujo público
  locales/{es,en}.json               # claves i18n del toggle

src/story_engine/
  aois/grammar.py                    # infer_gender + NAMES_TO_GENDER (SE MANTIENEN, fallback) + _effective_gender
  aois/text_generator.py             # usa character_genders side-channel
  aois/character_assigner.py         # assign_character_names / assign_names_by_attributes
  aois/character_attributes.py       # Character.gender (ya existe)
  aois/schemas.py                    # CharacterWithAttributesSchema/CharacterDescriptionSchema.gender (ya existen)
  schemas.py                         # StoryRequest.characters / character_descriptions / character_attributes
  modes/modes.py                     # propagación de gender por modo (mode 4 omitido hoy)
src/domains/stories/services/story/ # builder del par público (characters_override → request)
tests/unit/story_engine/            # tests de gramática/concordancia a actualizar
```

## Estilo de código

El campo nuevo en los tipos FE es **opcional** (ausente = deseleccionado = fallback BE):

```ts
export type CharacterGender = "m" | "f";

export interface PublicCharacterOverride {
  name: string;
  description?: string;
  attrs?: PublicPresetCharacterAttrs["attrs"];
  gender?: CharacterGender;         // undefined al inicio (deseleccionado); solo viaja si se elige
}
```

El control sigue el DS (reusar primitivo, i18n, sin paleta cruda). Ejemplo de uso en card:

```tsx
<GenderToggle
  value={c.gender}
  onChange={(g) => patch(i, { gender: g })}
  label={t("character.genderLabel")}   // aria-label; opciones t("character.gender.m"/"f")
/>
```

Convenciones: `type="button"` en cualquier botón del control; toggle accesible
(`role="radiogroup"`/`aria-pressed` según el primitivo); textos user-facing con `t()` en
es+en; clases de escala Tailwind (no arbitrarias) salvo donde el primitivo ya las fije.

## Estrategia de testing

- **FE (Vitest):**
  - `buildStoryPayload` incluye `gender` por personaje en modos 3/4 **solo cuando está
    seleccionado**; lo omite cuando está deseleccionado.
  - El toggle cambia el género en el estado y dispara `onChange`; arranca deseleccionado.
- **BE (pytest):**
  - **Género explícito gana:** `"f"` provisto en `CharacterDescriptionSchema`/
    `CharacterWithAttributesSchema` se propaga a `character_genders` y a la concordancia
    (`interactiva_oracion`, `verbo`) **sin** pasar por `infer_gender`.
  - **Fallback intacto:** sin género → se infiere por nombre (los tests existentes de
    inferencia, p. ej. `"Aurelia" → "f"`, **siguen valiendo**). Ajustar solo los que rompan
    por el cambio de propagación en modos 3/4.
  - Par público: `gender` del override mapea a los schemas (mode 3/4); ausente → fallback.
- **Smoke headed** (playwright-cli, modo headed) sobre `:8000`: togglear género en una card
  de cada flujo y confirmar que el payload sale con el género elegido.

## Límites

- **Siempre:** correr `pnpm build` + `vitest` (FE) y `pytest` story_engine + `ruff` (BE)
  antes de cada commit; preservar `type="button"`; i18n es+en; reusar primitivos antes de
  crear; commits Conventional sin `Co-Authored-By`, author `Luciano Capretti`.
- **Preguntar primero:** agregar dependencias; exponer un tercer estado de género ("x"/
  neutro) en el FE; cambiar la firma pública del endpoint del par más allá de agregar el
  campo de género; tocar la rúbrica o modelos no relacionados.
- **Nunca:** tirar/migrar destructivamente la DB local; commitear secretos; borrar
  `infer_gender`/`NAMES_TO_GENDER` (se mantienen como fallback); rediseñar las cards.

## Criterios de éxito

1. Cada card de personaje en los 3 flujos muestra un toggle m/f, lindo y consistente con el
   DS, que arranca **deseleccionado**.
2. El género elegido viaja al backend en los modos que lo transmiten (**3/4** y par público),
   por personaje. Modo 2 muestra el toggle pero no lo transmite.
3. Cuando viene género explícito, el backend lo usa para la concordancia **sin inferir**.
4. Sin género provisto (deseleccionado / modo 2 / preset sin override), el backend **infiere
   por nombre** (fallback actual `infer_gender`), sin error. `infer_gender`/`NAMES_TO_GENDER`
   siguen existiendo.
5. `pnpm build` limpio, `vitest` verde (incluye tests nuevos), `pytest tests/unit/story_engine`
   verde (tests de inferencia preservados + nuevos de override), `ruff` limpio.
6. Smoke headed: en cada flujo (3/4), togglear a femenino produce un payload con `gender:"f"`
   para ese personaje; dejarlo deseleccionado no manda el campo.

## Preguntas abiertas (resueltas)

1. **Canal de género para modo 2** → **No se aborda.** Decisión del usuario: "no te
   preocupes por el modo 2". Modo 2 sigue mandando solo `characters: string[]` y, al no
   transportar género, cae en masculino genérico en el BE. El toggle se cablea para modos
   3/4 + par público.
2. **Primitivo del toggle** → `GenderToggle` sobre **`ToggleGroup`** (Radix), no sobre
   `SegmentedToggle`. Motivo: el usuario pidió **azul (m) / rosado (f) por opción** y
   `SegmentedToggle` solo pinta un pill de un color. Reusa la misma base Radix, estilada por
   item. Tokens `--color-gender-m/f(-soft)` en `index.css`.
3. **Etiquetas/íconos** → **Íconos ♂/♀** con `aria-label` i18n (Masculino/Femenino).
   Seleccionado: borde + fondo soft + **ícono del color del género**. Además, en el
   `CharacterEditor` el toggle **reemplaza al numeral romano** (se elimina i./ii./iii.).
