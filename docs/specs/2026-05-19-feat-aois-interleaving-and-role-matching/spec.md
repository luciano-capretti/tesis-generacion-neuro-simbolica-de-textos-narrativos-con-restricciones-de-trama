# Spec: feat — AOIs interleaving + role matching (cierre de quality pass)

> Fase: **SPECIFY**
> Rama: `feat/aois-interleaving-and-role-matching` (base: `main`)
> Fecha: 2026-05-19
> Scope: **mediano** (cerrar lo entregado + sumar testing + config + docs; **calibración real de pesos queda como CO follow-up**, ver §"Carry-over" del PR)

---

## Contexto

La rama trae 3 commits de mejora del `story_engine` (Sofi, 2026-05-18) que tocan dos ejes narrativos centrales: cómo se **intercalan los plot spans de distintos AOIs** y cómo se **asignan personajes con atributos a roles** en cada span.

Lo entregado:

1. **`weighted_round_robin`** (commit `6cb6646`): nueva estrategia de interleaving. Reemplaza la vieja `parallel` (que era equivalente funcional de `round_robin` — redundante). Cada AOI toma N spans consecutivos por turno según un dict de pesos fijos (`WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS`).
2. **Prompt LLM con ejemplo concreto** (commit `a6fc4eb`): el prompt del modo `llm` ahora incluye un ejemplo input/output literal, mejor que el dump abstracto anterior.
3. **Asignación bipartita ponderada** (commit `f8bc6a4`): `assign_roles_bipartite()` con DP exacta (n_chars ≤ 15) + greedy fallback. Distancia euclidiana **ponderada por atributo por rol** (`ROLE_ATTRIBUTE_WEIGHTS`). `ROLE_ATTRIBUTE_PROFILES` ampliado a ~40 roles cubriendo todas las variantes que aparecen en los AOIs registrados.

Los 3 cambios están funcionando (smoke manual via `tools/experiments/check_character_assignment_comprehensive.py`), pero la rama todavía no es mergeable porque le faltan testing, cleanup de prod, sincronización con el FE/storage cliente, y documentación.

## Objetivo

Cerrar la rama como **PR mergeable a `main`** llenando los gaps de calidad de los 3 cambios, sin sumar features nuevas. El visual y el contrato API se mantienen; solo se removió `parallel` (no estaba en uso productivo) y se añadió `weighted_round_robin`.

**Constraint principal**: las buenas prácticas del proyecto (memoria `feedback_best_practices`) — ruff limpio sobre archivos tocados, tests pytest en `tests/unit/story_engine/`, mypy strict si los archivos están en módulo canario (no aplica hoy a `aois/`), comentarios solo cuando el WHY no es obvio, sin `print()` en código de prod.

## Supuestos

1. **`weighted_round_robin`** ya está activado en el contrato API: `src/api/constants.py:STRATEGIES` lista la opción, `src/api/routers/public.py:/api/options` la sirve al FE, y `src/story_engine/schemas.py:InterleavingStrategy` la acepta como Literal válido. El FE consume `getOptions()` dinámicamente, no hay hardcode de strategies. **Verificado en audit pre-spec.**
2. **`parallel`** ya no se acepta: el backend devuelve 422 si llega esa string. **No hay generaciones nuevas en producción usando `parallel`** — el modo era equivalente a `round_robin`, no agregaba nada distinguible en el cuento generado.
3. **`assign_names_by_attributes`** se monta en `src/story_engine/modes/modes.py:267` (mode 4 de generación). El seed `42` está hardcodeado en `modes.py:265` — es decisión de reproducibilidad existente, no se toca en este PR.
4. Los `ROLE_ATTRIBUTE_PROFILES` y `ROLE_ATTRIBUTE_WEIGHTS` actuales son una **primera aproximación heurística**, no calibrada con datos. La calibración real (correr generaciones contra el corpus + LaaJ, comparar scores entre weights, iterar) queda como CO follow-up dedicado.
5. El `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` (4 AOIs con peso 2, resto peso 1) es decisión narrativa de Sofi para los AOIs con mini-arcos de 2+2; vive correctamente en `schema_generator.py` pero está sin documentar el por qué.
6. El smoke script `check_character_assignment_comprehensive.py` (370 LOC) sigue siendo útil como herramienta de exploración manual; no se convierte a pytest sino que se complementa con tests unitarios formales.

## Stack

Sin nuevas deps. Tests con `pytest` + `pytest-asyncio` ya configurado (ver `tests/unit/conftest.py`). Mypy/ruff con la config de `pyproject.toml` que ya conocemos.

## Comandos

Estándar del proyecto:

```bash
docker compose up --build
docker compose exec web pytest tests/unit/story_engine/aois/ -v
docker compose exec web ruff check src/story_engine/aois/
docker compose exec web ruff format src/story_engine/aois/
docker compose exec web python tools/experiments/check_character_assignment_comprehensive.py
```

Frontend (para validar que `parallel` no quedó en localStorage):

```bash
cd frontend && pnpm typecheck && pnpm test
```

## Estructura del proyecto (target tras este PR)

```
src/story_engine/
├── aois/
│   ├── character_attributes.py        [tocado: aclarar docstrings, sin cambios estructurales]
│   ├── character_assigner.py          [tocado: print() → logger.debug, sin cambios funcionales]
│   ├── schema_generator.py            [tocado: WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS extraído + docstring]
│   ├── prompts.py                     [sin cambios — el prompt nuevo ya es el correcto]
│   └── aoi_weights.py                 [NUEVO opcional — solo si justifica vs dejar en schema_generator]
│
tests/unit/story_engine/
├── aois/                              [NUEVO directorio]
│   ├── __init__.py
│   ├── test_character_attributes.py   distancia ponderada, get_role_profile/weights, bipartite, greedy fallback
│   ├── test_character_assigner.py     intra-AOI consistency, allow_reuse, mode by_attributes
│   └── test_schema_generator.py       interleaving sequential/round_robin/weighted_round_robin/random, parallel rechazado
│
docs/
└── prompts/
    └── prompts-live.md                [actualizado: nuevo prompt LLM interleaving con ejemplo]

frontend/src/schemas/
└── last-story-request.ts              [revisar: si valida interleaving_strategy, agregar migración defensiva
                                       "parallel" → "round_robin" al parsear localStorage]
```

## Estilo de código

Sigue el del proyecto. Para este PR específicamente:

- **Cero `print()`** en `src/story_engine/aois/character_assigner.py` (líneas 187, 206–219 del estado actual). Reemplazar por `logger.debug(...)` con extras estructurados (`extra={"aoi": ..., "span": ..., "role": ..., "distance": ...}`). El smoke script `check_character_assignment_comprehensive.py` SÍ puede seguir con `print` — es CLI exploratorio, no prod.
- Tests siguen el patrón de `tests/unit/`: factories existentes + fixtures locales si hace falta. Cero llamadas reales a LLM — usar el fixture `mock_llm_client` global cuando el path lo requiera (el modo `llm` de interleaving usa LLM provider).
- Ruff + format limpios antes de cada commit (`ruff check --fix src/story_engine/aois/` + `ruff format src/story_engine/aois/`).
- Comentarios: solo donde el WHY no es obvio. Ejemplo: la lógica del DP con bitmask en `assign_roles_bipartite` ya tiene contexto en el commit message; un comentario corto en el `@lru_cache(maxsize=None)` explicando "memoizado por (role_idx, used_mask) — complejidad 2^n_chars con corte greedy si n>15" suma.
- Si `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` queda donde está, agregar un comment en bloque con la justificación narrativa (¿por qué esos 4 AOIs? ¿de dónde sale el peso 2?). Si se extrae a archivo dedicado (`aoi_weights.py`), el archivo entero documenta.

## Estrategia de testing

| Pieza | Tests |
|---|---|
| `calculate_attribute_distance` ponderada | distancia simétrica, distancia con peso 0 ignora el atributo, distancia weighted ≠ unweighted, edge cases (atributos iguales = 0) |
| `get_role_profile` / `get_role_attribute_weights` | rol conocido devuelve perfil específico, rol desconocido devuelve `DEFAULT_ROLE_PROFILE` + pesos uniformes, case-insensitive |
| `get_best_character_for_role` | mejor candidato según distancia ponderada, `used_characters` filtra, fallback a `available_characters` si todos usados |
| `assign_roles_bipartite` (DP path) | n_chars ≤ 15 da asignación óptima global (no greedy), todos los roles asignados a personajes únicos, costo total ≤ greedy |
| `assign_roles_bipartite` (greedy fallback) | n_chars > 15 usa greedy, no se cuelga, no repite personajes |
| `assign_names` (consistencia intra-AOI) | mismo placeholder dentro de un AOI = mismo nombre, distintos AOIs pueden tener nombres distintos, `allow_reuse=False` bloquea repetición global |
| `assign_names_by_attributes` | mode 4 happy path con `character_attributes`, asignación deterministica con seed fijo, span con más roles que chars usa fallback |
| `_interleave_weighted_round_robin` | un solo AOI = orden interno respetado, AOI con peso 2 toma 2 spans por turno, AOI sin peso explícito = peso 1, AOIs agotados se filtran del rotation, edge case lista vacía |
| `_interleave_sequential` / `round_robin` / `random` | sanity check de que el split no rompió las otras estrategias (regresión guard) |
| `parallel` removed | `generate_schema(interleaving_strategy="parallel")` lanza `ValueError` con mensaje claro |
| Prompt LLM | el template renderiza el ejemplo correctamente, contiene `<<SPANS_JSON>>` y los placeholders esperados |

Cobertura mínima objetivo: **+25 tests nuevos** en `tests/unit/story_engine/aois/`.

## Límites

**Siempre:**
- Tests + ruff + mypy verdes antes de cada commit (mypy strict no aplica a `aois/` pero sí a archivos canarios si los toco).
- Conventional Commits sin co-author (memoria `feedback_commits`).
- Commit SDD (spec+plan+tasks) PRIMERO en un solo commit + push + crear PR draft (memoria `feedback_sdd_commit_strategy` + workflow nuevo desde PR FE-7).
- pnpm si toca frontend.
- Mantener compatibilidad de import paths existentes — el código consumidor en `src/story_engine/modes/modes.py` no debería tocarse para este PR.

**Preguntar primero:**
- Si extraer `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` a archivo dedicado (`aoi_weights.py`) o dejarlo inline en `schema_generator.py` con docstring expandido. Mi recomendación: inline + comment, evita un archivo de 10 LOC nuevo.
- Si la migración defensiva de `last-story-request` localStorage ("parallel" → "round_robin") amerita o si confiamos en que ningún user lo tiene cacheado. Mi recomendación: agregar la migración, es defensiva y no-destructiva (3 líneas en el resolver Zod).
- Si tests del modo `llm` con mock van en este PR o se delegan al CO. Mi recomendación: incluir 1 test mockeado de la integración (renderiza prompt + parsea respuesta), no de la calidad del LLM.

**Nunca:**
- Tocar el seed `42` de `CharacterNameAssigner` en `modes.py:265` (decisión existente fuera del scope).
- Tocar el contrato API de `/api/options` (ya está sincronizado).
- Cambiar los pesos numéricos actuales de `ROLE_ATTRIBUTE_WEIGHTS` ni los perfiles. Esa calibración va al CO.
- Mergear sin OK explícito (memoria `feedback_merge_authorization`).

## Criterios de éxito

1. `src/story_engine/aois/character_assigner.py` sin `print()` — solo `logger.debug(...)` con extras estructurados.
2. **+25 tests pytest** nuevos en `tests/unit/story_engine/aois/` pasando.
3. `pytest tests/unit/story_engine/ -v` verde end-to-end (sin regresiones en lo viejo).
4. `ruff check src/story_engine/aois/` limpio (0 errors).
5. `ruff format --check src/story_engine/aois/` limpio.
6. `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` documentado (inline o archivo) con justificación narrativa.
7. `docs/prompts/prompts-live.md` actualizado con el nuevo prompt del modo `llm` de interleaving (snippet del template + ejemplo de respuesta esperada).
8. Frontend: `schemas/last-story-request.ts` migra defensivamente `"parallel" → "round_robin"` al parsear localStorage (con test del schema).
9. Tipos de la rama no rompen frontend (`pnpm typecheck` verde) ni backend.
10. PR description incluye:
    - Resumen de los 3 commits originales + qué se cerró en este PR.
    - **Nota explícita**: "Scope mediano. La calibración empírica de `ROLE_ATTRIBUTE_PROFILES` y `ROLE_ATTRIBUTE_WEIGHTS` con datos del LaaJ queda como CO follow-up — ver carry-over."
    - Link al CO nuevo en `docs/process/carry-over.md`.

## Preguntas abiertas

1. **`WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` inline vs archivo dedicado**: las 2 opciones funcionan. Inline ahorra un archivo, archivo dedicado hace más obvio el "knob de tuning". Recomendación: **inline + comment expandido**.
2. **Test del modo `llm` con `mock_llm_client`**: ¿lo incluimos en este PR o lo defer? Recomendación: **incluir 1 test de integración mockeado** (prompt render + parse de respuesta), no más.
3. **CO follow-up para calibración**: ¿lo abro yo en este PR (CO-24) con el plan tentativo (correr X generaciones × Y configs, comparar scores LaaJ, iterar weights) o lo dejamos como TODO genérico que el usuario formaliza después? Recomendación: **abrir CO-24 ahora con plan tentativo**, así queda registrado.
4. **Migración defensiva de localStorage**: ¿agregar al schema Zod o ignorar? Recomendación: **agregar** — es 3 líneas, defensiva, evita 1 caso de smoke roto si algún user tiene cache vieja.
