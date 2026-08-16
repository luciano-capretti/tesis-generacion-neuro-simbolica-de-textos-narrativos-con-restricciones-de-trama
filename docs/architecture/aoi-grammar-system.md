# Sistema AOI / grammar — referencia

> **TL;DR**: el stack neuro-simbólico de generación de cuentos tiene 3 capas: AOIs (estructuras narrativas como datos Python), composición (intercala spans de varios AOIs en un `PlotSchema`), y léxico (verbo+objeto por atom para emitir oraciones planas). Hay 15 AOIs catalogados, 5 estrategias de interleaving, 5 modos de generación (0..4), 2 paths de asignación de personajes (random / Hungarian por atributos). Este doc es la referencia descriptiva del sistema.

---

## 1. Modelo mental

El stack tiene tres capas que conviene separar antes de tocar nada.

### 1.1 Capa simbólica — AOIs (Axis of Interest)

Un **AOI** es una estructura narrativa fija definida como datos Python en
`src/story_engine/aois/all_aoi/<archivo>.py`. Cada AOI declara:

- Un `name` (el identificador, en mayúsculas, ej. `"JOURNEY"`).
- Un `protagonist_role` (rol principal — hoy metadata informativa, no usada por el assigner).
- Una lista `roles` (todos los roles que aparecen en sus atoms).
- Una lista `plot_spans` (las etapas narrativas del AOI, en orden).

Cada `PlotSpan` tiene un `name` y una lista de `plots_atoms`. Cada `PlotAtom` declara `characters={role: placeholder_inicial}` y `objects={...}`. El placeholder se reemplaza por el nombre real del personaje en runtime durante la asignación (§5).

Ejemplo mínimo (JOURNEY):

```python
AxisOfInterest(
    id="aoi_journey",
    name="JOURNEY",
    protagonist_role="traveller",
    roles=["traveller"],
    plot_spans=[
        PlotSpan(name="Out", plots_atoms=[
            PlotAtom(name="Departure", characters={"traveller": "Hero"}, objects={}, description="..."),
        ]),
        PlotSpan(name="Back", plots_atoms=[
            PlotAtom(name="Return", characters={"traveller": "Hero"}, objects={}, description="..."),
        ]),
    ],
)
```

Los 15 AOIs se cargan en runtime vía `src/story_engine/aois/registry.py` (función `_discover_all_aoi`, descubre por sufijo `_aoi` en variables exportadas). El registro vive en `list_of_aoi`.

### 1.2 Capa de composición — `PlotSchemaGenerator`

`src/story_engine/aois/schema_generator.py` toma N AOIs y los intercala con una de 5 estrategias para producir un `PlotSchema` ordenado (lista plana de `PlotSpan`s). El `PlotSchema` es lo que después consume el LLM o el generador léxico.

Las 5 estrategias y el dict `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` se describen en §3.

### 1.3 Capa léxica — `grammar.py` + `text_generator.py`

`src/story_engine/aois/grammar.py` mapea cada tupla `(aoi, span, atom)` a un verbo y un objeto en español (dicts `VERBOS_POR_ATOM` y `OBJETOS_POR_ATOM`, post-PR #73). `text_generator.py` recorre el schema y emite oraciones planas tipo `"Hero parte hacia lo desconocido."`. Esa salida es **input al LLM** en el path `generation_method="gramatica"`; en `aoi_directo` el LLM recibe el `PlotSchema` como JSON directamente. Detalles en §6.

---

## 2. Catálogo de AOIs

Los 15 AOIs definidos hoy:

| Name | Protagonist role | Spans | Roles | Descripción | Archivo |
|---|---|---|---|---|---|
| `CALL TO ACTION REWARD` | `called` | 2 | called, caller, rewarded | Un héroe recibe un llamado y eventualmente es recompensado. | [`call_to_action_reward.py`](../../src/story_engine/aois/all_aoi/call_to_action_reward.py) |
| `CONFLICT` | `attacker` | 2 | attacker, defender, winner, loser | Lucha entre atacante y defensor, con desenlace ganador/perdedor. | [`conflict.py`](../../src/story_engine/aois/all_aoi/conflict.py) |
| `DONOR` | `tested` | 2 | tested, tester, user, gift | Héroe es probado por un donante, recibe y usa un agente mágico. | [`donor.py`](../../src/story_engine/aois/all_aoi/donor.py) |
| `INTERDICTION VIOLATED` | `interdicted` | 3 | interdicted, interdicter, absentee, violator (+ 3 cruft) | Una prohibición es establecida, hay ausencia, la prohibición se viola. | [`interdiction_violated.py`](../../src/story_engine/aois/all_aoi/interdiction_violated.py) |
| `JOURNEY` | `traveller` | 2 | traveller | Salida y regreso transformado. | [`journey.py`](../../src/story_engine/aois/all_aoi/journey.py) |
| `KIDNAPPING` | `abducted` | 2 | abducted, abductor, rescuer | Secuestro seguido de rescate. | [`kidnapping.py`](../../src/story_engine/aois/all_aoi/kidnapping.py) |
| `KIDNAPPING PUNISHMENT` | `abducted` | 3 | abducted, abductor, rescuer, punished | Secuestro, rescate, castigo al secuestrador. | [`kidnapping_punishment.py`](../../src/story_engine/aois/all_aoi/kidnapping_punishment.py) |
| `PURSUIT` | `pursued` | 2 | pursuer, pursued | Persecución y escape. | [`pursuit.py`](../../src/story_engine/aois/all_aoi/pursuit.py) |
| `RAGS 2 RICHES` | `aspirer` | 4 | aspirer | Pobreza → aspiración → transformación → riqueza. | [`rags2_riches.py`](../../src/story_engine/aois/all_aoi/rags2_riches.py) |
| `RELENTING GUARDIAN` | `attacker` | 4 | lover, beloved, guardian (+ attacker/defender cruft) | Pareja quiere unirse, guardián se opone, finalmente cede. | [`relenting_guardian.py`](../../src/story_engine/aois/all_aoi/relenting_guardian.py) |
| `REPENTANCE` | `repenter` | 3 | repenter | Villano se transforma, se arrepiente, es perdonado. | [`repentance.py`](../../src/story_engine/aois/all_aoi/repentance.py) |
| `RIVALRY` | `rival1` | 3 | rival1, rival2 | Rivalidad declarada → cooperación → reconciliación. | [`rivalry.py`](../../src/story_engine/aois/all_aoi/rivalry.py) |
| `SHIFTING LOVE` | `lover` | 3 | lover, beloved, rival | Primer encuentro → cambio de amor → reconciliación. | [`shifting_love.py`](../../src/story_engine/aois/all_aoi/shifting_love.py) |
| `TASK` | `solver` | 2 | setter, solver | Tarea encomendada y resuelta. | [`task.py`](../../src/story_engine/aois/all_aoi/task.py) |
| `UNRELENTING GUARDIAN` | `attacker` | 4 | lover, beloved, guardian (+ attacker/defender cruft) | Como RELENTING GUARDIAN pero el guardián no cede. | [`unrelenting_guardian.py`](../../src/story_engine/aois/all_aoi/unrelenting_guardian.py) |

> **Nota sobre roles "cruft"**: algunos AOIs declaran en su lista `roles=[...]` nombres de rol que no aparecen en ningún `characters={...}` de sus atoms (típicamente residuos de copy-paste entre AOIs hermanos). Esto no afecta runtime — el assigner solo opera sobre las keys de `characters`. Detalles en el item C de la auditoría.

### 2.1 Ejemplo en detalle: `RAGS 2 RICHES`

Estructura completa según [`rags2_riches.py`](../../src/story_engine/aois/all_aoi/rags2_riches.py):

```
RAGS 2 RICHES (protagonist_role=aspirer, 4 spans)
├── Span "Rags"
│   └── PlotAtom "Poverty"            characters={aspirer: Hero}
├── Span "Aspiration"
│   └── PlotAtom "Aspiration"         characters={aspirer: Hero}
├── Span "Transformation"
│   └── PlotAtom "Transformation"     characters={aspirer: Hero}
└── Span "Riches"
    └── PlotAtom "Reward"             characters={aspirer: Hero}
```

Los 4 spans usan el mismo rol único (`aspirer`), normalizado en PR #60: el cache `aoi_role_to_name` en `assign_names` garantiza que el placeholder `Hero` se reemplace por el mismo personaje real a lo largo del AOI completo.

Léxico asociado en `grammar.py`:

| Atom | Verbo | Objeto |
|---|---|---|
| `Rags / Poverty` | `vive en pobreza` | `""` |
| `Aspiration / Aspiration` | `aspira a más` | `""` |
| `Transformation / Transformation` | `se transforma` | `""` |
| `Riches / Reward` | `alcanza la riqueza` | `""` |

Para los 14 AOIs restantes ver los archivos referenciados en la tabla.

---

## 3. Estrategias de interleaving

`PlotSchemaGenerator.generate_schema(aoi_names, interleaving_strategy=...)` produce un `PlotSchema` combinando los spans de los AOIs seleccionados según una de 5 estrategias:

| Strategy | Función en `schema_generator.py` | Descripción |
|---|---|---|
| `sequential` | `_interleave_sequential` | Concatena todos los spans del primer AOI, después los del segundo, etc. |
| `round_robin` | `_interleave_round_robin` | Toma 1 span de cada AOI en orden circular hasta agotar todos. |
| `weighted_round_robin` | `_interleave_weighted_round_robin` | Variante de `round_robin` con cuotas por AOI definidas en el dict `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS`. AOIs no listados usan peso 1 (= `round_robin` para ellos). |
| `random` | `_interleave_random` | Elige aleatoriamente el siguiente AOI a consumir, respetando el orden interno de cada uno. |
| `llm` | `_interleave_llm` | Consulta a un LLM (provider hardcoded `"google"`) con el listado de spans y le pide el orden. Fallback append-at-end para ids faltantes; `logger.warning` para ids inválidos. |

### 3.1 Ejemplos comparables

Input hipotético consistente para los 5: AOI `A` con 3 spans (`A.s0, A.s1, A.s2`), AOI `B` con 2 spans (`B.s0, B.s1`).

| Strategy | Output |
|---|---|
| `sequential` | `[A.s0, A.s1, A.s2, B.s0, B.s1]` |
| `round_robin` | `[A.s0, B.s0, A.s1, B.s1, A.s2]` |
| `weighted_round_robin` (A=2, B=1) | `[A.s0, A.s1, B.s0, A.s2, B.s1]` |
| `random` | cualquier permutación que preserve `A.s0 < A.s1 < A.s2` y `B.s0 < B.s1` |
| `llm` | cualquier orden devuelto por el modelo; si devuelve menos ids, los faltantes se appendean al final |

### 3.2 `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS`

Dict hardcoded en `schema_generator.py` con 4 AOIs con peso 2 (los demás default 1): `RAGS 2 RICHES`, `RELENTING GUARDIAN`, `SHIFTING LOVE`, `UNRELENTING GUARDIAN`. Justificación narrativa: cada uno forma una pareja secuencial inseparable (setup + resolución) que se rompe mal con round-robin estricto 1-1. La calibración empírica de los pesos vs LaaJ queda como trabajo futuro.

### 3.3 Validaciones de entrada

`generate_schema` rechaza con `ValueError` descriptivo (PR #74):

- `aoi_names == []` → `"aoi_names no puede estar vacío"`.
- Duplicados → `"aoi_names contiene duplicados: [...]"` listando los repetidos.
- AOI no encontrado en el registry → `"AOI 'X' no encontrado. AOIs disponibles: [...]"`.

---

## 4. Modos de generación (0..4)

Los 5 modos son variantes de pipeline construidas sobre las mismas piezas. Cada uno se selecciona vía `StoryRequest.mode`.

| Mode | Pipeline | Inputs requeridos (más allá de `plot`) | Estrategia default | `generation_method` default | Notas |
|---|---|---|---|---|---|
| `0` | Prompt directo, sin schema ni gramática | — | — | — | Baseline puro: solo trama + género + personajes. |
| `1` | Plot Schema con AOIs elegidos por LLM si no se pasan | `plot_schema_aois` opcional | `sequential` | — (siempre envía schema como JSON) | Si no hay AOIs el LLM elige 2 vía `template_prompt_generar_axis_of_interest`. |
| `2` | Plot Schema explícito con dos sub-paths | `plot_schema_aois`, `plot_schema_strategy` | `sequential` | `gramatica` | El path `gramatica` genera oraciones planas con `grammar.py` y se las pasa al LLM; `aoi_directo` envía el schema como JSON. |
| `3` | Interleaving comparison con asignación random de personajes | `interleaving_aois` | `random` | `aoi_directo` | Mode pensado para comparar contra mode 0 en el experimento de tesis. |
| `4` | Interleaving comparison con asignación Hungarian por atributos | `interleaving_aois`, `character_attributes` | `random` | `aoi_directo` | Como mode 3 pero los personajes vienen con atributos numéricos y el matching es óptimo (§5). |

Detalles:

- **Mode 0** ([`mode0.py`](../../src/story_engine/modes/mode0.py)): usa `prompt_components.build_story_prompt(..., structure=None)`. Es el baseline contra el cual se mide el aporte de la estructura.
- **Mode 1** ([`mode1.py`](../../src/story_engine/modes/mode1.py)): si `data.plot_schema_aois` está vacío, llama a `get_bests_aoi` que pide al LLM elegir entre los 15. Fallback: `available_names[:2]` si el LLM falla (item E6 del audit).
- **Mode 2** ([`mode2.py`](../../src/story_engine/modes/mode2.py)): dos pipelines internos según `generation_method`. El path `gramatica` consume `grammar.py` y `text_generator.py` en cadena completa para emitir oraciones planas que el LLM transforma en cuento; el path `aoi_directo` envía el `PlotSchema` como JSON sin pasar por el léxico. Mode 2 es el único que tiene `gramatica` como **default**, pero modes 3 y 4 también pueden ejecutar ese path si el request explícita `generation_method="gramatica"` (sus defaults son `aoi_directo`).
- **Mode 3** y **Mode 4** ([`modes.py`](../../src/story_engine/modes/modes.py)): comparten ~95% del código (item E3 del audit). La diferencia útil es cómo se asignan los personajes a los roles del schema (§5).

El experimento de tesis (12 presets × 3 pair_types) compara **mode 0 vs mode 3 vs mode 4** — ver [`../research/experiments.md`](../research/experiments.md).

---

## 5. Asignación de personajes a roles

Después de construir el `PlotSchema`, los placeholders en `characters={role: ...}` se reemplazan por nombres reales. Hay 2 paths en [`character_assigner.py`](../../src/story_engine/aois/character_assigner.py):

### 5.1 `assign_names(schema, character_names, allow_reuse)` — random con cache

Recorre cada span; para cada rol nuevo elige aleatoriamente un nombre del pool y lo cachea en `aoi_role_to_name[(aoi_name, role)]`. El cache garantiza que el mismo rol del mismo AOI reciba el mismo nombre en todos los spans (consistencia intra-AOI). Si `allow_reuse=False`, los nombres no se repiten entre AOIs.

Usado por **mode 3**.

### 5.2 `assign_names_by_attributes(schema, characters, allow_reuse)` — Hungarian por atributos

Cada `Character` trae un `CharacterAttributes(valentia, bondad, astucia, maldad, carisma)` con valores 1-5. El assigner busca el matching bipartito óptimo entre personajes y roles minimizando la **distancia euclidiana ponderada** entre los atributos del personaje y el `ROLE_ATTRIBUTE_PROFILES[role]` del rol, con los pesos por dimensión que define `ROLE_ATTRIBUTE_WEIGHTS[role]`.

Implementación en [`character_attributes.py`](../../src/story_engine/aois/character_attributes.py):

- `assign_roles_bipartite(roles, characters)` arma una matriz de costos `n_roles × n_chars` y resuelve con `scipy.optimize.linear_sum_assignment` (Hungarian, O(n³)).
- Si `n_chars < n_roles` o si scipy falla en runtime, fallback greedy con `get_best_character_for_role` (reuso permitido en runtime safety; envuelto en try/except + `logger.exception`).
- Roles sin entrada en `ROLE_ATTRIBUTE_PROFILES` caen al `DEFAULT_ROLE_PROFILE` neutral `(3, 3, 3, 3, 3)` — el test `tests/unit/story_engine/aois/test_profile_coverage.py` previene que esto pase silenciosamente cuando se agrega un AOI nuevo.

Usado por **mode 4**.

### 5.3 Catálogo de perfiles

`ROLE_ATTRIBUTE_PROFILES` y `ROLE_ATTRIBUTE_WEIGHTS` están definidos en [`character_attributes.py`](../../src/story_engine/aois/character_attributes.py). Hay ~30 entradas (una por rol declarado en algún AOI). La calibración empírica de los pesos vs LaaJ queda como cleanup futuro (T4.5 del audit).

---

## 6. Estado del léxico

[`grammar.py`](../../src/story_engine/aois/grammar.py) declara dos dicts module-level (PR #73 los extrajo de funciones locales para facilitar testing):

- **`VERBOS_POR_ATOM: dict[tuple[str, ...], dict[Literal["sg", "pl"], str]]`** — verbo en español para cada `(aoi, span, atom)`, en sus dos formas de número. Función `verbo(aoi, span, atom, number="sg")` consulta el dict con fallback a `(aoi, span)` y finalmente a `FALLBACK_VERBO[number]` (donde `FALLBACK_VERBO = {"sg": "realiza una acción en", "pl": "realizan una acción en"}`). El kwarg `number` es opcional (default `"sg"`) — los call-sites canónicos (despachador + wrappers) lo pasan explícito.
- **`OBJETOS_POR_ATOM: dict[tuple[str, ...], ObjetoEntry]`** — cada entrada es un `TypedDict` con `{"frase": str, "prep_complemento": str | None}`. `predicado()` concatena `frase` siempre y `prep_complemento + complemento` solo si el caller pasa complemento humano. Evita prep colgante (A5) tipo `"X cambia de amor por."` cuando no hay complemento.
- **`VERBOS_FEM_POR_ATOM: dict[tuple[str, ...], dict[VerbForm, str]]`** — variaciones por género femenino. Solo entradas con participio variable (~11 atoms del tipo `"es secuestrado"` → `"es secuestrada"`). Verbos invariantes en español (`"parte"`, `"lucha"`, `"conoce"`...) no aparecen — `verbo(..., gender="f")` cae al base masculino vía fallback chain.

### 6.1 API pública de generación de oraciones

| Función | Uso |
|---|---|
| `interactiva_oracion(aoi, span, atom, heroes: list[Hero])` | **Entrypoint canónico.** `Hero` es un `NamedTuple(name, gender)`. Despacha por `len(heroes)`: 1 → sg; 2 → sg con `heroes[1]` como complemento (preserva semántica histórica); ≥3 → pl coordinado. Plural por género: all-f → fem; mixed/all-m → masc genérico (regla clásica español). |
| `oracionUnicoSujeto(aoi, span, atom, hero)` | `@deprecated`. Wrapper thin que construye `Hero(hero, None)` (género decide por fallback masculino). |
| `oracionDosSujetos(aoi, span, atom, hero, sujeto2)` | `@deprecated`. Wrapper thin que construye `[Hero(hero), Hero(sujeto2)]`. |
| `oracionMultipleSujetos(aoi, span, atom, hero, sujeto2, sujeto3)` | `@deprecated`. Wrapper thin que construye 3 `Hero` con gender None. |

[`text_generator.py`](../../src/story_engine/aois/text_generator.py) recorre un `PlotSchema` y concatena las oraciones de cada atom usando estas funciones. La salida es el input al LLM en el path `mode 2/3/4 + generation_method="gramatica"`.

### 6.2 Cómo extender al agregar un atom

Si se agrega un `PlotAtom` nuevo a un AOI existente:

1. Agregar la entrada correspondiente en `VERBOS_POR_ATOM` y `OBJETOS_POR_ATOM`.
2. Correr `pytest tests/unit/story_engine/aois/test_grammar_coverage.py` — los tests `test_every_real_atom_has_verbo_entry`, `test_every_real_atom_has_objeto_entry` y `test_grammar_has_no_dead_entries` (PR #73) detectan keys faltantes o sobrantes.

Si se agrega un rol nuevo:

1. Agregar perfil en `ROLE_ATTRIBUTE_PROFILES` y `ROLE_ATTRIBUTE_WEIGHTS` (mismo archivo).
2. Correr `pytest tests/unit/story_engine/aois/test_profile_coverage.py` — el test `test_every_aoi_role_has_profile` (PR #73) detecta roles sin perfil.

### 6.3 Limitaciones conocidas

Documentadas factual y referidas al audit para análisis:

- ~~Sin concordancia verbo-sujeto plural~~ **Resuelto en PR #76** (`fix/grammar-verb-conjugation`): `VERBOS_POR_ATOM` lleva `{sg, pl}`; `interactiva_oracion(heroes)` despacha sg/pl correctamente. Las 3 funciones `oracion*` son wrappers `@deprecated`.
- ~~Sin concordancia verbo-sujeto por género~~ **Resuelto en PR de género + A5** (`fix/grammar-gender-and-prepositions`): `VERBOS_FEM_POR_ATOM` cubre ~11 participios variables; `Hero` NamedTuple lleva `gender` opcional; plural mixto → masculino genérico (regla clásica español); inferencia heurística `_infer_gender` para nombres sin gender explícito.
- ~~Preposición acoplada al objeto~~ **Resuelto en PR de género + A5**: `OBJETOS_POR_ATOM` separa `frase` de `prep_complemento`. La prep solo se imprime cuando hay complemento humano.
- Fallback silencioso: si una tupla no figura en el dict, devuelve `FALLBACK_VERBO` sin avisar — los tests de cobertura mitigan esto en tiempo de test, no en runtime (item A3).

---

## 7. Punteros

- **Prompts vivos del sistema**: [`../prompts/prompts-live.md`](../prompts/prompts-live.md). Templates que efectivamente reciben los LLMs.
- **Diseño experimental**: [`../research/experiments.md`](../research/experiments.md). 12 experimentos, 3 tramas × 4 corridas, modelos prod/local.
- **Registry de AOIs**: [`../../src/story_engine/aois/registry.py`](../../src/story_engine/aois/registry.py) — entrypoint canónico para enumerar AOIs en runtime (`list_of_aoi`, `indice_aoi`).
- **SDD specs de los PRs del Tier 1**:
  - PR #60 — [`../specs/2026-05-19-feat-aois-interleaving-and-role-matching/`](../specs/2026-05-19-feat-aois-interleaving-and-role-matching/)
  - PR #73 — [`../specs/2026-05-21-grammar-coverage-tests-and-typos/`](../specs/2026-05-21-grammar-coverage-tests-and-typos/)
  - PR #74 — [`../specs/2026-05-21-modes-logger-grammar-cleanup/`](../specs/2026-05-21-modes-logger-grammar-cleanup/)
  - Este doc — [`../specs/2026-05-21-aoi-grammar-system-reference/`](../specs/2026-05-21-aoi-grammar-system-reference/)
