# Tasks: Concordancia de género + preposición separada del objeto

> Tareas discretas para implementar [`./spec.md`](./spec.md) según [`./plan.md`](./plan.md). Cada una tiene acceptance + verify + archivos tocados. Orden secuencial (TDD parcial — ver plan.md).

---

## Pre-implementación

- [ ] **T0 — Confirmar branch y precondiciones**
  - **Acceptance**: estamos en `fix/grammar-gender-and-prepositions`, sin cambios sin commitear, base = `main` (origin actualizado a `377acf7`).
  - **Verify**:
    - `git branch --show-current` → `fix/grammar-gender-and-prepositions`.
    - `git status` → clean (excepto la carpeta de specs).
    - `git rev-parse HEAD` == `git rev-parse origin/main` == `377acf7`.
  - **Files**: ninguno.

- [ ] **T0.1 — Pre-flight: validar consumers (R1 + Character.gender no existe)**
  - **Acceptance**: confirmar que ningún consumer fuera de scope depende del shape viejo de `OBJETOS_POR_ATOM` ni asume que `Character` tiene `gender`.
  - **Verify**:
    - `grep -rn "OBJETOS_POR_ATOM" src/ tests/ tools/ 2>/dev/null` → solo `grammar.py` + `test_grammar_coverage.py`.
    - `grep -rn "Character.gender\|character\.gender\|\.gender" src/ tests/ tools/ 2>/dev/null | grep -v test_grammar` → 0 matches (`gender` no se usa hoy en ningún consumer).
    - `grep -rn "character_genders\|CharacterGender" src/ tests/ tools/ 2>/dev/null` → 0 matches (nombre nuevo, no debe pre-existir).
  - **Files**: ninguno (validación). Documentar hallazgos en `notas.md` si aparecen.

---

## T1 — A5: shape nuevo de OBJETOS_POR_ATOM

- [ ] **T1.1 — Definir `ObjetoEntry` TypedDict y reemplazar `FALLBACK_OBJETO`**
  - **Acceptance**: en `grammar.py`:
    - `from typing import TypedDict` (si no está).
    - `class ObjetoEntry(TypedDict): frase: str; prep_complemento: str | None`.
    - `FALLBACK_OBJETO: ObjetoEntry = {"frase": "", "prep_complemento": None}` reemplaza el string actual.
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import FALLBACK_OBJETO; assert FALLBACK_OBJETO == {'frase': '', 'prep_complemento': None}"` sin error.
  - **Files**: `src/story_engine/aois/grammar.py`.

- [ ] **T1.2 — Migrar las 43 entradas de `OBJETOS_POR_ATOM` a `ObjetoEntry`**
  - **Acceptance**: cada entrada del dict pasa de `str` a `ObjetoEntry`:
    - Si el string actual NO termina en preposición (ej. `"contra su enemigo"`, `"a casa"`, `"hacia lo desconocido"`) → `{"frase": "<actual>", "prep_complemento": None}`.
    - Si el string es solo preposición (`"por"`, `"a"`, `"con"`) → `{"frase": "", "prep_complemento": "<actual>"}`.
    - Si el string termina en preposición pero también lleva frase fija (ej. `"una tarea difícil otorgada por"`, `"un llamado a la acción de"`, `"un objeto mágico de"`) → `{"frase": "<sin la prep final>", "prep_complemento": "<la prep>"}`. Ej: `{"frase": "una tarea difícil otorgada", "prep_complemento": "por"}`.
    - Si el string vacío y no requiere complemento (REPENTANCE, RAGS 2 RICHES) → `{"frase": "", "prep_complemento": None}`.
    - Casos discutibles documentar en `notas.md`.
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import OBJETOS_POR_ATOM; assert all(isinstance(v, dict) and 'frase' in v and 'prep_complemento' in v for v in OBJETOS_POR_ATOM.values())"` sin error.
    - `python -c "from src.story_engine.aois.grammar import OBJETOS_POR_ATOM; print(len(OBJETOS_POR_ATOM))"` → 43.
    - Casos canónicos:
      - `("CONFLICT","Struggle","Struggle")` → `{"frase": "contra su enemigo", "prep_complemento": None}`.
      - `("KIDNAPPING","Abduction","Abduction")` → `{"frase": "", "prep_complemento": "por"}`.
      - `("TASK","TaskSet","DifficultTask")` → `{"frase": "una tarea difícil otorgada", "prep_complemento": "por"}`.
      - `("REPENTANCE","Transformation","Transformation")` → `{"frase": "", "prep_complemento": None}`.
  - **Files**: `src/story_engine/aois/grammar.py`, eventual `docs/specs/2026-05-23-grammar-gender-and-prepositions/notas.md`.

- [ ] **T1.3 — Refactor `predicado()` para usar `ObjetoEntry`**
  - **Acceptance**: el cuerpo de `predicado` cambia a:
    ```python
    obj_entry = OBJETOS_POR_ATOM.get((aoi, span, atom)) or OBJETOS_POR_ATOM.get((aoi, span)) or FALLBACK_OBJETO
    if obj_entry["frase"]:
        partes.append(obj_entry["frase"])
    if complemento:
        if obj_entry["prep_complemento"]:
            partes.append(obj_entry["prep_complemento"])
        partes.append(complemento)
    ```
    - `objeto()` función queda obsoleta (se preserva como wrapper que retorna `frase` por backcompat si algún test la importa, o se borra si grep prueba que no la usa nadie).
  - **Verify**:
    - `grep -rn "from src.story_engine.aois.grammar import.*objeto\b" src/ tests/ tools/` → si 0 matches, borrar `objeto()`; si hay matches, mantener wrapper.
    - `python -c "from src.story_engine.aois.grammar import predicado; assert predicado('SHIFTING LOVE','LoveShift','LoveShift', number='pl') == 'cambian de amor'"` (sin complemento → sin prep).
    - `python -c "from src.story_engine.aois.grammar import predicado; assert predicado('KIDNAPPING','Abduction','Abduction', complemento='Teo', number='sg') == 'es secuestrado por Teo'"`.
  - **Files**: `src/story_engine/aois/grammar.py`.

---

## T2 — Smoke gate post-T1

- [ ] **T2 — Suite story_engine sigue verde post-refactor**
  - **Acceptance**: ningún test rompe por el cambio de shape de OBJETOS_POR_ATOM.
  - **Verify**: `MSYS_NO_PATHCONV=1 docker compose exec -T web bash -c 'PYTHONPATH=/app pytest tests/unit/story_engine/ -v'` → verde, baseline ~108 (story_engine actual post-#76).
  - **Files**: ninguno.

---

## T3 — Tests A5 anti-prep-colgante

- [ ] **T3 — `test_grammar_a5_prep.py` nuevo**
  - **Acceptance**: archivo nuevo `tests/unit/story_engine/aois/test_grammar_a5_prep.py` con:
    - Helper `_all_aoi_span_atom_tuples()` (copy del test existente).
    - `test_a5_no_dangling_prep_len_1`: parametrizado sobre las 43 tuplas, `interactiva_oracion(..., [Hero("Ana")])` no termina en `"por."`, `"con."`, `"a."`, `"de."`, `"para."`, `"contra."`, `"hacia."`, `"hasta."`, `"desde."`.
    - `test_a5_no_dangling_prep_len_3`: idem para len=3.
    - `test_a5_complemento_si_engancha_prep_humano`: para los atoms con `prep_complemento` no-None (ej. KIDNAPPING/Abduction), `interactiva_oracion(..., [Hero("Ana"), Hero("Teo")])` SÍ contiene la prep entre objeto y complemento (ej. `"por Teo"` aparece en el output).
  - **Nota**: este test depende de T4 (Hero NamedTuple); si T4 no está listo, usar `list[str]` provisional y migrar en T10.
  - **Verify**: `pytest tests/unit/story_engine/aois/test_grammar_a5_prep.py -v` → todos verdes.
  - **Files**: `tests/unit/story_engine/aois/test_grammar_a5_prep.py` (NUEVO).

---

## T4 — Hero NamedTuple + signatures

- [ ] **T4 — Definir `Hero` y `Gender`, extender `verbo`/`predicado` con kwarg `gender`**
  - **Acceptance**:
    - `from typing import Literal, NamedTuple` en `grammar.py`.
    - `Gender = Literal["m", "f", "x"]` declarado a nivel módulo.
    - `class Hero(NamedTuple): name: str; gender: Gender | None = None`.
    - `verbo(aoi, span, atom, *, number: VerbForm, gender: Gender = "m") -> str` — kwarg-only ambos.
    - `predicado(aoi, span, atom, complemento=None, *, number: VerbForm, gender: Gender = "m") -> str` propaga gender.
    - El default `gender="m"` aplica solo para callers que aún no migraron a Hero; los call-sites canónicos pasan explícito.
    - **No** modificar `VERBOS_POR_ATOM` ni implementar la lógica de género del verbo todavía (eso es T5).
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import Hero, Gender; h = Hero('Ana'); assert h.name == 'Ana' and h.gender is None"`.
    - `python -c "from src.story_engine.aois.grammar import verbo; assert verbo('JOURNEY','Out','Departure', number='sg', gender='f') == 'parte'"` (aún sin VERBOS_FEM → cae a base m que es 'parte').
  - **Files**: `src/story_engine/aois/grammar.py`.

---

## T5 — VERBOS_FEM_POR_ATOM

- [ ] **T5 — Curar las entradas con participio variable**
  - **Acceptance**: agregar `VERBOS_FEM_POR_ATOM: dict[tuple[str,...], dict[VerbForm, str]]` después de `VERBOS_POR_ATOM` con TODAS las entradas cuyo verbo base tiene participio variable. Lista mínima:
    - `("DONOR","Tested","Tested")`: `{"sg":"es probada","pl":"son probadas"}`
    - `("CALL TO ACTION REWARD","Reward","Reward")`: `{"sg":"es recompensada","pl":"son recompensadas"}`
    - `("PURSUIT","Chase","Pursuit")`: `{"sg":"es perseguida","pl":"son perseguidas"}`
    - `("KIDNAPPING","Abduction","Abduction")`: `{"sg":"es secuestrada","pl":"son secuestradas"}`
    - `("KIDNAPPING","Rescue","Rescue")`: `{"sg":"es rescatada","pl":"son rescatadas"}`
    - `("KIDNAPPING PUNISHMENT","Kidnapping","Abduction")`: `{"sg":"es secuestrada","pl":"son secuestradas"}`
    - `("KIDNAPPING PUNISHMENT","Punishment","Punishment")`: `{"sg":"es castigada","pl":"son castigadas"}`
    - `("INTERDICTION VIOLATED","Interdiction","Interdiction")`: `{"sg":"es advertida","pl":"son advertidas"}`
    - `("REPENTANCE","RepentanceRewarded","RepentanceRewarded")`: `{"sg":"es perdonada","pl":"son perdonadas"}`
    - `("RELENTING GUARDIAN","Obstacle","UnrelentingGuardian")`: `{"sg":"es impedida","pl":"son impedidas"}`
    - `("UNRELENTING GUARDIAN","Obstacle","UnrelentingGuardian")`: `{"sg":"es impedida","pl":"son impedidas"}`
    - Verbos invariantes (`parte/parten`, `lucha/luchan`, `conoce/conocen`, `coopera/cooperan`, etc.) NO van.
  - Actualizar `verbo()` para consultar `VERBOS_FEM_POR_ATOM` cuando `gender == "f"` con fallback al base masculino.
  - Actualizar `FALLBACK_VERBO` para que también tenga su variante fem si aplica (ej. `"realiza una acción en"` no cambia por género — dejar igual).
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import VERBOS_FEM_POR_ATOM; assert ('KIDNAPPING','Abduction','Abduction') in VERBOS_FEM_POR_ATOM; assert VERBOS_FEM_POR_ATOM[('KIDNAPPING','Abduction','Abduction')]['sg'] == 'es secuestrada'"`.
    - `python -c "from src.story_engine.aois.grammar import verbo; assert verbo('KIDNAPPING','Abduction','Abduction', number='sg', gender='f') == 'es secuestrada'"`.
    - `python -c "from src.story_engine.aois.grammar import verbo; assert verbo('JOURNEY','Out','Departure', number='sg', gender='f') == 'parte'"` (invariante).
    - `python -c "from src.story_engine.aois.grammar import verbo; assert verbo('KIDNAPPING','Abduction','Abduction', number='sg', gender='x') == 'es secuestrado'"` ('x' → m).
  - **Files**: `src/story_engine/aois/grammar.py`.

---

## T6 — Inferencia heurística

- [ ] **T6 — `_infer_gender` + `NAMES_TO_GENDER`**
  - **Acceptance**: en `grammar.py`:
    - `NAMES_TO_GENDER: dict[str, Gender]` con ~30-40 nombres curados: Aurelia(f), Nora(f), Sofía(f), María(f), Ana(f), Cora(f), Dora(f), Beatriz(f), Carmen(f), Lucía(f), Teo(m), Bruno(m), Juan(m), JP(m), Luis(m), Beto(m), Carlos(m), Pedro(m), Pablo(m), Diego(m), Marcos(m), Tomás(m), Mateo(m), Hugo(m), Iván(m), Andrés(m), Felipe(m), Gabriel(m), Joaquín(m), Manuel(m), etc.
    - `def _infer_gender(name: str) -> Gender`: prefix-match exacto en el dict; sino regla `name.endswith("a") → "f"`, default `"m"`.
    - Función privada (underscore) — uso interno solo.
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import _infer_gender; assert _infer_gender('Aurelia') == 'f'; assert _infer_gender('Teo') == 'm'; assert _infer_gender('Marisa') == 'f'; assert _infer_gender('Xavier') == 'm'"`.
  - **Files**: `src/story_engine/aois/grammar.py`.

---

## T7 — Schemas Pydantic (Character.gender + PlotSchema.character_genders)

- [ ] **T7.1 — `Character.gender` opcional**
  - **Acceptance**: en `src/story_engine/aois/character_attributes.py`, agregar a `Character`:
    ```python
    gender: Literal["m", "f", "x"] | None = Field(default=None, description="Género gramatical para concordancia (sg/pl × m/f)")
    ```
  - **Verify**:
    - `python -c "from src.story_engine.aois.character_attributes import Character, CharacterAttributes; c = Character(name='Ana', attributes=CharacterAttributes(valentia=3,bondad=3,astucia=3,maldad=3,carisma=3)); assert c.gender is None"`.
    - `python -c "from src.story_engine.aois.character_attributes import Character, CharacterAttributes; c = Character(name='Ana', attributes=CharacterAttributes(valentia=3,bondad=3,astucia=3,maldad=3,carisma=3), gender='f'); assert c.gender == 'f'"`.
  - **Files**: `src/story_engine/aois/character_attributes.py`.

- [ ] **T7.2 — Schemas Pydantic en `aois/schemas.py`**
  - **Acceptance**: agregar `gender: Literal["m","f","x"] | None = None` a `CharacterAttributesSchema`, `CharacterWithAttributesSchema`, y `CharacterDescriptionSchema`. Agregar a `PlotSchema`:
    ```python
    character_genders: dict[str, Literal["m","f","x"]] | None = None
    ```
  - **Verify**:
    - `python -c "from src.story_engine.aois.schemas import CharacterAttributesSchema, CharacterWithAttributesSchema, CharacterDescriptionSchema, PlotSchema; assert 'gender' in CharacterAttributesSchema.model_fields; assert 'gender' in CharacterWithAttributesSchema.model_fields; assert 'gender' in CharacterDescriptionSchema.model_fields; assert 'character_genders' in PlotSchema.model_fields"`.
    - `python -c "from src.story_engine.aois.schemas import PlotSchema; assert PlotSchema.model_fields['character_genders'].default is None"`.
  - **Files**: `src/story_engine/aois/schemas.py`.

- [ ] **T7.3 — `StoryRequest` (en `src/story_engine/schemas.py`)**
  - **Acceptance**: si `StoryRequest.character_attributes` o `character_descriptions` referencian los schemas anteriores, el campo `gender` queda automáticamente disponible. Verificar y, si hay un schema inline distinto, agregar el campo.
  - **Verify**:
    - `grep -n "character_attributes\|character_descriptions\|gender" src/story_engine/schemas.py | head` y validar shape.
    - `python -c "from src.story_engine.schemas import StoryRequest; import json; print(json.dumps(StoryRequest.model_json_schema()['$defs'], default=str)[:500])"` muestra `gender` en los sub-schemas.
  - **Files**: `src/story_engine/schemas.py` (si requiere cambio).

---

## T8 — character_assigner populate

- [ ] **T8.1 — `assign_names_by_attributes` populate `schema.character_genders`**
  - **Acceptance**: tras asignar nombres, agregar al schema:
    ```python
    schema.character_genders = {c.name: c.gender or _infer_gender(c.name) for c in characters}
    ```
    (donde `characters` es la lista de `Character` recibida).
  - **Verify**: test inline que crea schema + characters con gender mixto, llama `assign_names_by_attributes`, verifica `schema.character_genders` no-None y con keys correctas.
  - **Files**: `src/story_engine/aois/character_assigner.py`.

- [ ] **T8.2 — `assign_names` (random) populate por inferencia**
  - **Acceptance**: tras asignar nombres del pool `character_names: list[str]`:
    ```python
    schema.character_genders = {name: _infer_gender(name) for name in character_names}
    ```
  - **Verify**: test inline que llama `assign_names(schema, ['Aurelia', 'Teo', 'Nora'])` y verifica `schema.character_genders == {'Aurelia': 'f', 'Teo': 'm', 'Nora': 'f'}`.
  - **Files**: `src/story_engine/aois/character_assigner.py`.

---

## T9 — text_generator

- [ ] **T9 — `text_generator` construye `list[Hero]`**
  - **Acceptance**: en `src/story_engine/aois/text_generator.py`:
    ```python
    from src.story_engine.aois.grammar import Hero, interactiva_oracion, _infer_gender

    def generate_text(schema: PlotSchema) -> str:
        gender_lookup = schema.character_genders or {}
        text = ""
        for span in schema.plots_span:
            for atom in span.plots_atoms:
                heroes = [
                    Hero(name=name, gender=gender_lookup.get(name) or _infer_gender(name))
                    for name in atom.characters.values()
                ]
                text += interactiva_oracion(span.axis_of_interest, span.name, atom.name, heroes) + "\n"
        return text
    ```
  - **Verify**:
    - `grep -n "Hero\|interactiva_oracion" src/story_engine/aois/text_generator.py` → import + 2 usos.
    - `pytest tests/unit/story_engine/ -v` → verde.
  - **Files**: `src/story_engine/aois/text_generator.py`.

---

## T10 — Dispatcher con género

- [ ] **T10.1 — `interactiva_oracion` acepta `list[Hero]` y elige género plural**
  - **Acceptance**: reescribir el cuerpo:
    ```python
    def interactiva_oracion(aoi: str, span: str, atom: str, heroes: list[Hero]) -> str:
        if not heroes:
            raise ValueError("interactiva_oracion requiere al menos 1 hero")

        def eff_g(h: Hero) -> Gender:
            return h.gender if h.gender in ("m", "f") else "m"

        if len(heroes) == 1:
            g = eff_g(heroes[0])
            partes = [sujeto(heroes[0].name), predicado(aoi, span, atom, number="sg", gender=g)]
        elif len(heroes) == 2:
            g = eff_g(heroes[0])
            partes = [sujeto(heroes[0].name), predicado(aoi, span, atom, complemento=heroes[1].name, number="sg", gender=g)]
        else:
            all_f = all(eff_g(h) == "f" for h in heroes)
            g_plural: Gender = "f" if all_f else "m"
            names = [h.name for h in heroes]
            sujetos = ", ".join(names[:-1]) + " y " + names[-1]
            partes = [sujeto(sujetos), predicado(aoi, span, atom, number="pl", gender=g_plural)]

        return " ".join(partes) + "."
    ```
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import interactiva_oracion, Hero; assert interactiva_oracion('KIDNAPPING','Abduction','Abduction', [Hero('Aurelia','f')]) == 'Aurelia es secuestrada por.' or 'es secuestrada' in interactiva_oracion('KIDNAPPING','Abduction','Abduction', [Hero('Aurelia','f')])"`.
    - Test plural mixed: `[Hero('A','f'), Hero('B','m'), Hero('C','f')]` con KIDNAPPING/Abduction → output contiene `"son secuestrados"` (m genérico).
    - Test plural all-f: `[Hero('A','f'), Hero('B','f'), Hero('C','f')]` → `"son secuestradas"`.
  - **Files**: `src/story_engine/aois/grammar.py`.

- [ ] **T10.2 — Wrappers `oracion*` construyen Hero(name, None)**
  - **Acceptance**: los 3 wrappers actualizan internamente:
    ```python
    def oracionUnicoSujeto(aoi, span, atom, hero):
        return interactiva_oracion(aoi, span, atom, [Hero(hero, None)])

    def oracionDosSujetos(aoi, span, atom, hero, sujeto2):
        return interactiva_oracion(aoi, span, atom, [Hero(hero, None), Hero(sujeto2, None)])

    def oracionMultipleSujetos(aoi, span, atom, hero, sujeto2, sujeto3):
        return interactiva_oracion(aoi, span, atom, [Hero(hero, None), Hero(sujeto2, None), Hero(sujeto3, None)])
    ```
    Signature externa preservada exactamente (R8 del plan).
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import oracionUnicoSujeto; assert oracionUnicoSujeto('JOURNEY','Out','Departure','Ana') == 'Ana parte hacia lo desconocido.'"`.
    - Backward compat: tests existentes del PR #76 (`test_wrapper_unico_sujeto_backcompat`, etc.) siguen verdes.
  - **Files**: `src/story_engine/aois/grammar.py`.

---

## T11 — Tests de género

- [ ] **T11.1 — Extender `test_grammar_coverage.py`**
  - **Acceptance**: agregar `test_fem_entries_correspond_to_real_atoms`: toda key de `VERBOS_FEM_POR_ATOM` debe ser una tupla `(aoi, span, atom)` real (chequear contra `_all_aoi_span_atom_tuples()`). Junta orphans en lista y reporta.
  - **Verify**: `pytest tests/unit/story_engine/aois/test_grammar_coverage.py -v` → verde.
  - **Files**: `tests/unit/story_engine/aois/test_grammar_coverage.py`.

- [ ] **T11.2 — Extender `test_grammar_conjugation.py`**
  - **Acceptance**: agregar `test_fem_differs_from_base_m` parametrizado sobre `VERBOS_FEM_POR_ATOM.items()`: para cada entry fem, `fem["sg"] != base["sg"]` y `fem["pl"] != base["pl"]`.
  - **Verify**: `pytest tests/unit/story_engine/aois/test_grammar_conjugation.py -v` → verde.
  - **Files**: `tests/unit/story_engine/aois/test_grammar_conjugation.py`.

- [ ] **T11.3 — `test_grammar_gender.py` nuevo**
  - **Acceptance**: archivo nuevo con:
    - **Goldens género**:
      - `test_singular_female_uses_fem`: `Hero('Aurelia','f')` con KIDNAPPING/Abduction → output contiene `"es secuestrada"`, NO `"es secuestrado"`.
      - `test_plural_all_female_uses_fem`: 3 heroes 'f' con KIDNAPPING/Abduction → output contiene `"son secuestradas"`.
      - `test_plural_mixed_uses_masculine`: `[Hero('Aurelia','f'), Hero('Teo','m'), Hero('Nora','f')]` con KIDNAPPING/Abduction → `"son secuestrados"`, NO `"secuestradas"`.
      - `test_plural_all_male_uses_masculine`: `[Hero('Teo','m'), Hero('Bruno','m'), Hero('Luis','m')]` → `"son secuestrados"`.
    - **Inferencia**:
      - `test_inference_aurelia_is_f`: `_infer_gender("Aurelia") == "f"`.
      - `test_inference_teo_is_m`: `_infer_gender("Teo") == "m"`.
      - `test_inference_unknown_name_endswith_a_is_f`: `_infer_gender("Maritza") == "f"`.
      - `test_inference_unknown_name_default_m`: `_infer_gender("Xeli") == "m"`.
    - **Override explícito**:
      - `test_explicit_gender_overrides_inference`: `Hero('Aurelia','m')` (inferiría f pero explícito m) → output con verbo masculino.
    - **'x' colapsa a m**:
      - `test_x_gender_uses_masculine`: `Hero('Alex','x')` → masculino.
    - **Verbos invariantes preservan**:
      - `test_invariant_verb_does_not_change_by_gender`: `Hero('Aurelia','f')` con JOURNEY/Out/Departure → `"Aurelia parte hacia lo desconocido."` (no cambia).
  - **Verify**: `pytest tests/unit/story_engine/aois/test_grammar_gender.py -v` → ≥10 verdes.
  - **Files**: `tests/unit/story_engine/aois/test_grammar_gender.py` (NUEVO).

---

## T12 — Demo + docs

- [ ] **T12.1 — `main()` demo de `grammar.py` muestra caso femenino**
  - **Acceptance**: agregar bloque "4. Concordancia de género" al `main()` con ejemplos `Hero('Aurelia','f')` solo y `[Hero('Aurelia','f'), Hero('Nora','f')]` mostrando formas femeninas.
  - **Verify**: `docker compose exec -T web python -m src.story_engine.aois.grammar` corre sin error, output contiene `"secuestrada"` o `"perdonada"` en alguna línea.
  - **Files**: `src/story_engine/aois/grammar.py`.

- [ ] **T12.2 — Audit doc**
  - **Acceptance**: en `docs/audits/2026-05-19-aoi-grammar-system.md`:
    - Banner superior actualiza fecha (2026-05-23) + menciona el nuevo PR.
    - Item **A5** tachado: `~~Construcción de oración acoplada al objeto~~` + `**✅ Resuelto en PR de género + A5**` + link a este spec.
    - Nota sobre **género** (que estaba como CO del PR #76) marca cerrada.
  - **Verify**:
    - `grep -n "A5" docs/audits/2026-05-19-aoi-grammar-system.md` muestra item tachado + link al spec.
    - `grep -n "género\|genero" docs/audits/2026-05-19-aoi-grammar-system.md | head` muestra menciones actualizadas.
  - **Files**: `docs/audits/2026-05-19-aoi-grammar-system.md`.

- [ ] **T12.3 — Reference doc**
  - **Acceptance**: en `docs/architecture/aoi-grammar-system.md`:
    - §6.1 actualizar shape de `OBJETOS_POR_ATOM` y mencionar `Hero` NamedTuple + `gender` parámetro.
    - §6.3 Limitaciones: tachar A5 y la línea de género (si la hubiera); preservar A3.
  - **Verify**: `grep -n "A5\|OBJETOS_POR_ATOM\|Hero\|gender" docs/architecture/aoi-grammar-system.md | head`.
  - **Files**: `docs/architecture/aoi-grammar-system.md`.

---

## T13 — Verificación end-to-end

- [ ] **T13.1 — Suite aois completo**
  - **Verify**: `MSYS_NO_PATHCONV=1 docker compose exec -T web bash -c 'PYTHONPATH=/app pytest tests/unit/story_engine/aois/ -v'` → todos verdes.

- [ ] **T13.2 — Smoke suite completo**
  - **Verify**: `MSYS_NO_PATHCONV=1 docker compose exec -T web bash -c 'PYTHONPATH=/app pytest tests/unit/ -m "not slow"'` → ≥ 422 passed / 0 failed.

- [ ] **T13.3 — Lint + format**
  - **Verify**:
    - `docker compose exec -T web ruff check src/story_engine/aois/ src/story_engine/schemas.py tests/unit/story_engine/aois/test_grammar_a5_prep.py tests/unit/story_engine/aois/test_grammar_gender.py tests/unit/story_engine/aois/test_grammar_coverage.py tests/unit/story_engine/aois/test_grammar_conjugation.py` → exit 0.
    - `docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format --check src/story_engine/aois/ src/story_engine/schemas.py tests/unit/story_engine/aois/test_grammar_a5_prep.py tests/unit/story_engine/aois/test_grammar_gender.py tests/unit/story_engine/aois/test_grammar_coverage.py tests/unit/story_engine/aois/test_grammar_conjugation.py` → sin diff.

---

## T14 — Cierre

- [ ] **T14.1 — Commit único + push**
  - **Acceptance**: 1 commit con todos los cambios (código + 4 tests + 2 docs + SDD + opcional notas). Conventional Commits. Sin `Co-Authored-By`. Author `lucho.capretti@gmail.com`. Push a `origin/fix/grammar-gender-and-prepositions`.
  - **Verify**:
    - `git log --oneline -1`.
    - `git show --stat HEAD` lista 11-13 archivos.
    - `git log -1 --format="%ae"` → `lucho.capretti@gmail.com`.
    - `git log -1 --format="%B"` no contiene `Co-Authored-By`.

- [ ] **T14.2 — PR contra `main`**
  - **Acceptance**: PR creado, base = `main`, head = `fix/grammar-gender-and-prepositions`. Body menciona A5 + género + link al spec + link al audit.
  - **Verify**: `gh pr view <num> --repo JuanPabloConde10/tesis --json baseRefName,headRefName` → `baseRefName=main`, `headRefName=fix/grammar-gender-and-prepositions`.

---

## Resumen de archivos tocados

| Archivo | Acción | Origen |
|---|---|---|
| `src/story_engine/aois/grammar.py` | Modificado: ObjetoEntry + Hero + Gender + VERBOS_FEM + _infer_gender + verbo/predicado/interactiva con gender + wrappers + demo | T1, T4, T5, T6, T10, T12.1 |
| `src/story_engine/aois/character_attributes.py` | Modificado: Character gana gender opcional | T7.1 |
| `src/story_engine/aois/schemas.py` | Modificado: 3 schemas + PlotSchema ganan gender/character_genders | T7.2 |
| `src/story_engine/schemas.py` | Posible modificación si tiene schemas inline distintos | T7.3 |
| `src/story_engine/aois/character_assigner.py` | Modificado: populate schema.character_genders en ambos paths | T8.1, T8.2 |
| `src/story_engine/aois/text_generator.py` | Modificado: construye list[Hero] usando character_genders/inferencia | T9 |
| `tests/unit/story_engine/aois/test_grammar_coverage.py` | Extender: test_fem_entries_correspond_to_real_atoms | T11.1 |
| `tests/unit/story_engine/aois/test_grammar_conjugation.py` | Extender: test_fem_differs_from_base_m parametrizado | T11.2 |
| `tests/unit/story_engine/aois/test_grammar_a5_prep.py` | NUEVO: anti-prep-colgante parametrizado | T3 |
| `tests/unit/story_engine/aois/test_grammar_gender.py` | NUEVO: goldens género + inferencia + override + invariantes | T11.3 |
| `docs/audits/2026-05-19-aoi-grammar-system.md` | Modificado: A5 ✅ + género cerrado | T12.2 |
| `docs/architecture/aoi-grammar-system.md` | Modificado: §6.1 shape nuevo + §6.3 actualizado | T12.3 |
| `docs/specs/2026-05-23-grammar-gender-and-prepositions/{spec,plan,tasks}.md` | NUEVO (esta sesión) | SDD |
| `docs/specs/2026-05-23-grammar-gender-and-prepositions/notas.md` | NUEVO si hay hallazgos | T0.1, T1.2 |

**Total**: 13–15 archivos, ~400 LOC de código + ~700 LOC entre tests + SDD.

## Tiempo estimado

- T0 + T0.1: 10 min.
- T1 (3 sub): 50 min (T1.2 es el grueso — curación de 43 entradas).
- T2: 5 min.
- T3: 20 min.
- T4: 15 min.
- T5: 25 min.
- T6: 15 min.
- T7 (3 sub): 20 min.
- T8 (2 sub): 20 min.
- T9: 10 min.
- T10 (2 sub): 25 min.
- T11 (3 sub): 45 min.
- T12 (3 sub): 20 min.
- T13 (3 sub): 15 min.
- T14 (2 sub): 15 min.

**Total real**: ~310 min (~5h). Buffer: ~60 min para R5 (re-curación), R8 (signature conflict), edge cases.
