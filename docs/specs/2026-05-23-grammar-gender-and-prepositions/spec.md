# Spec: Concordancia de género + preposición separada del objeto

> **Contexto**: cierra **A5** (preposición acoplada al objeto produce frases tipo `"Nora, Teo y Aurelia cambian de amor por."`) y la dimensión de **género** (`"es secuestrado"` vs `"es secuestrada"`) que quedó como follow-up del PR #76 (A4 cerró número sg/pl). Branch sale de `main` (`377acf7`).

## Objetivo

Eliminar dos clases de errores gramaticales que hoy contaminan el input al LLM en `generation_method="gramatica"`:

1. **A5**: cuando un objeto del léxico termina en preposición (`"contra su enemigo"`, `"por"`, `"con su rival"`) y el dispatcher no inyecta complemento humano, la oración queda con la prep colgando antes del punto. Ejemplo real: `"Nora, Teo y Aurelia cambian de amor por."`.
2. **Género**: los verbos compuestos (`"es secuestrado"`, `"son rescatados"`) están hardcoded en masculino y producen frases inconsistentes con personajes femeninos: `"Aurelia es secuestrado por Teo."` debe ser `"Aurelia es secuestrada por Teo."`.

**User story implícita**: como autor del corpus, cuando un `PlotAtom` se realiza con personajes de género femenino quiero que el verbo concuerde sin que el LLM tenga que parchear downstream. Cuando un atom NO tiene complemento humano que vaya después de la preposición del objeto, la oración no debe terminar con preposición colgante.

## Supuestos

1. **Scope = solo A5 + género (m/f)**. Tiempos verbales siguen siendo presente (no se toca). 'x' / no-binario colapsa a masculino (default lingüístico español) — sin formas neutras con `-e`.
2. **A5 modelo de datos**: `OBJETOS_POR_ATOM[(aoi, span, atom)]` pasa de `str` a `{"frase": str, "prep_complemento": str | None}`. `predicado()` concatena `frase` siempre y `prep_complemento + complemento` solo si el caller pasó complemento humano.
3. **Género modelo de datos**: dict separado `VERBOS_FEM_POR_ATOM[(aoi, span, atom)] = {"sg": "es secuestrada", "pl": "son secuestradas"}`. **Solo entradas que difieren del masculino base.** Verbos invariantes (`"parte"`, `"lucha"`, `"conoce"`, etc.) no aparecen — `verbo(..., gender="f")` cae al base masculino vía fallback chain.
4. **Concordancia plural**:
   - All-f → forma femenina (`pl_f` del dict de variaciones).
   - All-m / mixed → forma masculina (regla clásica del español).
5. **`Character.gender`**: campo opcional `Literal["m","f","x"] | None = None` agregado a `Character` (Pydantic). `None` y `"x"` colapsan a masculino en runtime.
6. **API entrypoint**: `interactiva_oracion(aoi, span, atom, heroes: list[Hero])` donde `Hero = NamedTuple("Hero", [("name", str), ("gender", Gender | None)])`. Wrappers `oracion*` construyen `Hero(name, gender=None)` por backcompat estricto.
7. **Propagación end-to-end**:
   - `PlotSchema` gana campo opcional `character_genders: dict[str, Gender] | None = None`.
   - `assign_names_by_attributes` populate desde `Character.gender`.
   - `assign_names` (sin attributes) infiere por nombre con `_infer_gender`.
   - `text_generator` construye `Hero(name, gender)` consultando primero `character_genders` del schema, fallback a inferencia.
8. **Inferencia heurística** (`grammar.py::_infer_gender(name) -> Gender`):
   - Dict ad-hoc `NAMES_TO_GENDER` cubre los nombres de los 3 presets vivos + nombres clásicos comunes (~30-40 entradas).
   - Fallback: termina en `"a"` → `"f"`; sino `"m"`.
   - Documenta limitaciones (Cruz, Alex, René) en `notas.md`.
9. **FE no se toca**. El campo `gender` queda opcional en `CharacterAttributesSchema`/`StoryRequest`; frontends actuales siguen mandando requests sin él. Selector de género en UI queda como follow-up.
10. **Schema API**: `CharacterAttributesSchema` y `CharacterWithAttributesSchema` (en `aois/schemas.py`) + cualquier `CharacterDescriptionSchema` (en `story_engine/schemas.py`) ganan `gender: Literal["m","f","x"] | None = None`. Default None → backcompat estricto en OpenAPI.
11. **Backward compat de los wrappers**: `oracionUnicoSujeto/DosSujetos/MultipleSujetos` siguen recibiendo strings; internamente construyen `Hero(name, gender=None)`. Sin breaking change.
12. **Verbos plural-only resurrecting**: las 4 entradas que el PR #76 re-curó (`son impedidos`/`logran convencer`/`intentan convencer`/`fracasan en casarse`) ganan también sus formas femeninas en `VERBOS_FEM_POR_ATOM`.
13. **Sin cambios** en `modes/`, `schema_generator.py`, FE, ni `interleaving_experiments.json`. Cambios solo dentro de `src/story_engine/aois/` + `src/story_engine/schemas.py` (campo opcional).
14. **Branch destino**: `main`. PR autocontenido.

## Stack

- Python 3.11, pytest 9.0, Pydantic 2.x.
- Sin nuevas dependencias.
- Linter: ruff. Type checker: no strict en `aois/`.

## Comandos

```bash
# Tests del scope
docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/aois/ -v"

# Smoke completo
docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/ -m 'not slow'"

# Lint + format
docker compose exec web ruff check src/story_engine/aois/ src/story_engine/schemas.py tests/unit/story_engine/aois/
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format src/story_engine/aois/ src/story_engine/schemas.py tests/unit/story_engine/aois/

# Smoke funcional manual
docker compose exec -T web python -m src.story_engine.aois.grammar
```

## Estructura del proyecto

Archivos tocados:

```
src/story_engine/aois/
  grammar.py             # Refactor: OBJETOS_POR_ATOM a {frase, prep_complemento}, VERBOS_FEM_POR_ATOM nuevo, Hero NamedTuple, predicado/verbo con gender, dispatcher decide género plural, _infer_gender, demo actualizado
  character_attributes.py  # Character gana gender opcional
  character_assigner.py  # Populate schema.character_genders en ambos paths
  text_generator.py      # Construye list[Hero] usando schema.character_genders o inferencia
  schemas.py             # PlotSchema gana character_genders + CharacterAttributesSchema/WithAttributes gana gender

src/story_engine/
  schemas.py             # StoryRequest.character_attributes/character_descriptions ganan gender

tests/unit/story_engine/aois/
  test_grammar_coverage.py        # extender: verifica que VERBOS_FEM_POR_ATOM solo tenga entries de tuplas reales
  test_grammar_conjugation.py     # extender: invariantes de género (sg_f != sg_m donde existe entry)
  test_grammar_a5_prep.py         # NUEVO: tests que ninguna oración termina en preposición sin complemento
  test_grammar_gender.py          # NUEVO: golden tests literales con f/m/mixed/all-f + tests de inferencia

docs/specs/2026-05-23-grammar-gender-and-prepositions/
  spec.md plan.md tasks.md (notas.md)

docs/audits/2026-05-19-aoi-grammar-system.md   # A5 marcado Resuelto, género documentado como cerrado
docs/architecture/aoi-grammar-system.md        # §6.3 actualizado
```

## Estilo de código

### Shape de OBJETOS_POR_ATOM (A5)

```python
class ObjetoEntry(TypedDict):
    frase: str
    prep_complemento: str | None

OBJETOS_POR_ATOM: dict[tuple[str, ...], ObjetoEntry] = {
    ("JOURNEY", "Out", "Departure"): {"frase": "hacia lo desconocido", "prep_complemento": None},
    ("CONFLICT", "Struggle", "Struggle"): {"frase": "contra su enemigo", "prep_complemento": None},
    ("KIDNAPPING", "Abduction", "Abduction"): {"frase": "", "prep_complemento": "por"},
    ("SHIFTING LOVE", "LoveShift", "LoveShift"): {"frase": "", "prep_complemento": "por"},
    # ... 43 entradas
}
```

### Shape de VERBOS_FEM_POR_ATOM (género)

```python
VERBOS_FEM_POR_ATOM: dict[tuple[str, ...], dict[VerbForm, str]] = {
    ("KIDNAPPING", "Abduction", "Abduction"): {"sg": "es secuestrada", "pl": "son secuestradas"},
    ("KIDNAPPING", "Rescue", "Rescue"): {"sg": "es rescatada", "pl": "son rescatadas"},
    ("DONOR", "Tested", "Tested"): {"sg": "es probada", "pl": "son probadas"},
    ("REPENTANCE", "RepentanceRewarded", "RepentanceRewarded"): {"sg": "es perdonada", "pl": "son perdonadas"},
    ("RELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian"): {"sg": "es impedida", "pl": "son impedidas"},
    # ... solo entradas con participio variable
    # NO incluye: parte/parten, lucha/luchan, conoce/conocen, etc. (invariantes)
}
```

### `Hero` y `verbo` con género

```python
Gender = Literal["m", "f", "x"]

class Hero(NamedTuple):
    name: str
    gender: Gender | None = None  # None se trata como 'm'

def verbo(aoi: str, span: str, atom: str, *, number: VerbForm, gender: Gender = "m") -> str:
    """Retorna el verbo (sg/pl × m/f) según el AOI, span, atom, número y género."""
    if gender == "f":
        fem_entry = VERBOS_FEM_POR_ATOM.get((aoi, span, atom))
        if fem_entry and number in fem_entry:
            return fem_entry[number]
    # Fallback al base masculino (también cubre 'x', None y verbos invariantes)
    entry = VERBOS_POR_ATOM.get((aoi, span, atom), VERBOS_POR_ATOM.get((aoi, span), FALLBACK_VERBO))
    return entry.get(number, FALLBACK_VERBO[number])
```

### `predicado` con A5 + género

```python
def predicado(
    aoi: str,
    span: str,
    atom: str,
    complemento: str | None = None,
    *,
    number: VerbForm,
    gender: Gender = "m",
) -> str:
    partes = [verbo(aoi, span, atom, number=number, gender=gender)]

    obj_entry = OBJETOS_POR_ATOM.get((aoi, span, atom)) or {"frase": FALLBACK_OBJETO, "prep_complemento": None}
    if obj_entry["frase"]:
        partes.append(obj_entry["frase"])
    if complemento and obj_entry["prep_complemento"]:
        partes.append(obj_entry["prep_complemento"])
        partes.append(complemento)
    elif complemento:
        partes.append(complemento)

    return " ".join(partes)
```

### Dispatcher con género

```python
def interactiva_oracion(aoi: str, span: str, atom: str, heroes: list[Hero]) -> str:
    if not heroes:
        raise ValueError("interactiva_oracion requiere al menos 1 hero")

    def effective_gender(h: Hero) -> Gender:
        return h.gender if h.gender in ("m", "f") else "m"  # None y 'x' → m

    if len(heroes) == 1:
        g = effective_gender(heroes[0])
        partes = [sujeto(heroes[0].name), predicado(aoi, span, atom, number="sg", gender=g)]
    elif len(heroes) == 2:
        g = effective_gender(heroes[0])  # sujeto principal
        partes = [
            sujeto(heroes[0].name),
            predicado(aoi, span, atom, complemento=heroes[1].name, number="sg", gender=g),
        ]
    else:
        # Plural: f solo si todos los heroes son f; sino m (regla clásica español).
        all_f = all(effective_gender(h) == "f" for h in heroes)
        g: Gender = "f" if all_f else "m"
        names = [h.name for h in heroes]
        sujetos_str = ", ".join(names[:-1]) + " y " + names[-1]
        partes = [sujeto(sujetos_str), predicado(aoi, span, atom, number="pl", gender=g)]

    return " ".join(partes) + "."
```

### Inferencia heurística

```python
NAMES_TO_GENDER: dict[str, Gender] = {
    "Aurelia": "f", "Nora": "f", "Sofía": "f", "María": "f", "Ana": "f", "Cora": "f",
    "Teo": "m", "Bruno": "m", "Juan": "m", "JP": "m", "Luis": "m", "Beto": "m",
    # ... ~30-40 entradas curadas
}

def _infer_gender(name: str) -> Gender:
    """Inferencia best-effort. Documentado fallible: Cruz/Alex/René son ambiguos."""
    if name in NAMES_TO_GENDER:
        return NAMES_TO_GENDER[name]
    return "f" if name.endswith("a") else "m"
```

## Estrategia de testing

### Tests existentes que se extienden

- `test_grammar_coverage.py`: agregar `test_fem_entries_correspond_to_real_atoms` (toda key de `VERBOS_FEM_POR_ATOM` debe ser una tupla real).
- `test_grammar_conjugation.py`: agregar invariante parametrizado `test_fem_differs_from_base_m` (cuando hay entry en `VERBOS_FEM_POR_ATOM`, sg_f != sg_m y pl_f != pl_m).

### Tests nuevos

**`test_grammar_a5_prep.py`** — Anti-prep-colgante:
- Parametrizado sobre las 43 tuplas: `interactiva_oracion(..., 3 heroes)` no termina en `"por."`, `"con."`, `"a."`, `"de."`, etc.
- Idem `interactiva_oracion(..., 1 hero)`.
- Caso `len==2` con complemento: la oración SÍ puede tener prep antes del complemento humano.

**`test_grammar_gender.py`** — Concordancia género:
- Golden: `Hero("Aurelia", "f")` solo → `"Aurelia es secuestrada por."` (con A5 fix: `"Aurelia es secuestrada por Teo."` si complemento).
- Golden: `Hero("Aurelia", "f"), Hero("Nora", "f"), Hero("Sofía", "f")` (all-f) → `"...son secuestradas..."`.
- Golden: `Hero("Aurelia", "f"), Hero("Teo", "m"), Hero("Nora", "f")` (mixed) → `"...son secuestrados..."` (m genérico).
- Inferencia: `Hero("Aurelia", None)` → `_infer_gender("Aurelia") == "f"` → forma femenina.
- Override explícito: `Hero("Aurelia", "m")` ignora inferencia → masculino.
- `"x"` y `None` colapsan a m: `Hero("Alex", "x")` → masculino.
- Verbos invariantes preservan: `Hero("Aurelia", "f")` con JOURNEY/Out/Departure → `"Aurelia parte hacia lo desconocido."` (no cambia por género).

### Suite esperado

≥ 397 (baseline post-#76) + ~25 nuevos (parametrizados + golden + inferencia) ≈ **≥ 422 passed / 0 failed**.

## Límites

- **Siempre**: `pytest tests/unit/ -m "not slow"` antes de commit; ruff check + format; Conventional Commits; sin `Co-Authored-By`; author `lucho.capretti@gmail.com`.
- **Preguntar primero**: si algún test del suite asertea texto literal de gramática y rompe; si la concordancia plural por género causa output narrativamente raro en algún AOI; si el FE manda gender en el request (no debería, pero por las dudas).
- **Nunca**: tocar `modes/`, `schema_generator.py`, FE, `interleaving_experiments.json`; cambiar el contrato público de `Character`/`StoryRequest` de forma breaking; agregar dependencia externa de conjugación; eliminar wrappers deprecated.

## Criterios de éxito

1. **A5 cerrado**: ninguna oración generada por `interactiva_oracion(...)` con cualquier combinación válida de heroes termina en preposición colgante (test parametrizado sobre 43 atoms × 1/2/3 heroes).
2. **OBJETOS_POR_ATOM tiene shape `{frase, prep_complemento}`** para las 43 entradas. `prep_complemento` solo se imprime cuando hay complemento humano.
3. **VERBOS_FEM_POR_ATOM** contiene entries solo para atoms con participio variable (al menos las ~10 entradas con `"es X-ado/-ido"`). Para cada entry, sg_f ≠ sg_m y pl_f ≠ pl_m.
4. **`Character.gender`** existe como campo opcional. Default None.
5. **`PlotSchema.character_genders`** existe como campo opcional. Populate por ambos paths del assigner.
6. **`Hero` NamedTuple** definido; `interactiva_oracion` lo acepta. Wrappers `oracion*` construyen `Hero(name, None)` por defecto.
7. **Inferencia heurística** `_infer_gender`: dict + regla `endswith("a") → f`. Test cubre nombres del preset + casos ambiguos documentados.
8. **Plural mixto**: `Hero("Aurelia", "f"), Hero("Teo", "m"), Hero("Nora", "f")` con KIDNAPPING/Abduction → output contiene `"son secuestrados"` (m), no `"secuestradas"`.
9. **Plural all-f**: `[Hero("Aurelia","f"), Hero("Nora","f")]` con len==2 sigue siendo sg+complemento (preserva semántica 2-chars del PR #76); para len≥3 all-f, plural femenino.
10. **Backward compat estricto**: `oracionUnicoSujeto/DosSujetos/MultipleSujetos` siguen exportadas con misma signature; cero callers internos rotos; `text_generator` re-acepta `PlotSchema` que NO tiene `character_genders` (cae a inferencia).
11. **Suite verde**: `pytest tests/unit/ -m "not slow"` ≥ 422 passed / 0 failed.
12. **Lint limpio**: ruff sin warnings.
13. **PR contra `main`**.
14. **Audit doc**: A5 marcado ✅ Resuelto; nota sobre género agregada como cerrado. Reference doc §6.3 actualizado.

## Preguntas abiertas

Ninguna estructural. Las 14 decisiones (4+4+3 de las 3 rondas de Q&A + 3 assumptions adicionales) quedaron cerradas.

Posibles hallazgos durante implementación a documentar en `notas.md`:
- Conjugaciones femeninas que la regla `-ado→-ada` no cubra (perifrásticos como `"logra convencer"` no cambian por género).
- Nombres del FE (presets reales) que la inferencia heurística mapee mal — agregar al dict ad-hoc.
- Tests existentes que rompan por el cambio de shape de OBJETOS_POR_ATOM (esperado: cero, el único consumer real es `predicado()` interno).
