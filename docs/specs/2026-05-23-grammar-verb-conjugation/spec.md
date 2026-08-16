# Spec: Concordancia verbal de número en `grammar.py` (sg/pl)

> **Contexto**: cierra el item **A4** del audit [`docs/audits/2026-05-19-aoi-grammar-system.md`](../../audits/2026-05-19-aoi-grammar-system.md): el verbo del dict viene siempre en singular y `oracionMultipleSujetos` produce *"Aurelia y Teo conoce a Nora"*. Inversamente, 4 entradas del dict están hardcoded en plural (`"son impedidos"`, `"logran convencer"`, `"intentan convencer"`, `"fracasan en casarse"`) y rompen al revés si se invocan con un único sujeto. PR sale de `main` (`00c8b14`), no de una umbrella.

## Objetivo

Eliminar la inconsistencia de concordancia de número entre el sujeto de la oración generada y el verbo del léxico. Después del PR, ninguna combinación `(aoi, span, atom, n_heroes)` produce una oración con error de número.

**User story implícita**: como autor del corpus, cuando un `PlotAtom` tiene 1 personaje quiero que el verbo esté en singular y cuando tiene 3 o más quiero que esté en plural — sin que el LLM tenga que arreglar la concordancia downstream. La oración generada por `grammar.py` es **input al LLM** en el path `generation_method="gramatica"` (modes 2/3/4); cualquier error de número viaja literal al prompt y degrada la calidad de la generación.

### Bug a cerrar

- **A4** del audit: `oracionMultipleSujetos("...", "...", "...", "Aurelia", "Teo", "Nora")` → `"Aurelia y Teo conoce a Nora."` (verbo singular `conoce` para sujeto plural coordinado). Debe ser `"Aurelia y Teo conocen a Nora."`.
- **Bug simétrico**: `oracionUnicoSujeto("RELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian", "Aurelia")` → `"Aurelia son impedidos por."` (verbo plural `son impedidos` con sujeto singular). Hoy no llega a runtime porque `text_generator` usa `oracionUnicoSujeto` solo cuando `len(characters)==1`, pero el dict tiene formas plural-only que asumen `characters >= 2` sin que nada lo enforce.

## Supuestos

1. **Scope = solo número (sg/pl).** Género (`secuestrado` vs `secuestrada`) queda como carry-over futuro. La metadata por personaje (sexo gramatical) no existe hoy en `Character`.
2. **Modelo de datos**: `VERBOS_POR_ATOM[(aoi, span, atom)] = {"sg": "...", "pl": "..."}`. Los dicts hoy son `dict[tuple[str, ...], str]`; pasan a `dict[tuple[str, ...], dict[Literal["sg", "pl"], str]]`. `OBJETOS_POR_ATOM` NO cambia (los objetos no varían por número en este léxico).
3. **Cobertura completa**: los 43 verbos del dict actual se migran en este PR. No hay PR incremental.
4. **API entrypoint nuevo**: `interactiva_oracion(aoi, span, atom, heroes: list[str])` es la entrada canónica. Decide sg/pl por `len(heroes)` siguiendo la regla del despachador (§ Estilo de código).
5. **Despachador**:
   - `len(heroes) == 1` → singular, oración `"X verbo objeto"`.
   - `len(heroes) == 2` → singular, oración `"X verbo objeto Y"` (Y como complemento; preserva semántica actual de `text_generator` para CONFLICT/RIVALRY/SHIFTING LOVE).
   - `len(heroes) >= 3` → plural, oración `"X, Y y Z verbo objeto"` (sujeto compuesto coordinado).
6. **Backward compat**: `oracionUnicoSujeto`, `oracionDosSujetos`, `oracionMultipleSujetos` siguen existiendo como **wrappers thin sobre `interactiva_oracion(list)`** y se marcan `@deprecated` en el docstring. Cero breaking change para callers actuales.
7. **`text_generator.py`** (único caller no-demo) se migra a llamar solo `interactiva_oracion(list(j.characters.values()))` — elimina la lógica de despacho duplicada y cierra un bug latente (hoy si `len(characters) >= 4` solo se pasan los primeros 3).
8. **Verbos plural-only actuales** (`son impedidos`, `logran convencer`, `intentan convencer`, `fracasan en casarse`) se re-curan con su forma `sg` correspondiente, incluso si su único call-site narrativo realista es pareja (`len == 2`). Mantiene el invariante "todo atom tiene ambas formas".
9. **Fallback**: el invariante "todo atom real tiene `sg` Y `pl`" se enforcea con tests de cobertura. En runtime existen `FALLBACK_VERBO_SG` y `FALLBACK_VERBO_PL` como red defensiva (nunca debería activarse — si pasa, hay un atom huérfano que CI no detectó).
10. **Tests**: estrategia mixta — (a) cobertura estructural (todo atom real tiene ambas formas), (b) invariante de uso (`verbo(aoi, span, atom, n=2) == sg`, `verbo(..., n=3) == pl`), (c) ~5 golden tests literales para casos históricos (regression del A4 + regression del bug simétrico + 1 caso por cada función deprecated wrapper para que no se rompa el contrato).
11. **Sin cambios** en `modes/`, `schema_generator.py`, `character_assigner.py`, FE, ni `interleaving_experiments.json`. Todo backend dentro de `src/story_engine/aois/`.
12. **Branch destino del PR** = `main` (este PR no es parte de una umbrella).

## Stack

- Python 3.11, pytest 9.0 (`pytest-asyncio` mode auto), Pydantic 2.x.
- Sin nuevas dependencias.
- Linter: `ruff check` + `ruff format`.
- Type checker: `src/story_engine/aois/grammar.py` no está bajo mypy strict — mantener nivel actual. Sí agregar anotaciones precisas en las funciones nuevas/modificadas (PEP 604, `Literal["sg", "pl"]`).

## Comandos

```bash
# Tests del scope
docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/aois/ -v"

# Smoke completo
docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/ -m 'not slow'"

# Lint + format del scope
docker compose exec web ruff check src/story_engine/aois/grammar.py src/story_engine/aois/text_generator.py tests/unit/story_engine/aois/
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format src/story_engine/aois/grammar.py src/story_engine/aois/text_generator.py tests/unit/story_engine/aois/

# Smoke funcional manual (demo de grammar.py)
docker compose exec -T web python -m src.story_engine.aois.grammar
```

## Estructura del proyecto

Archivos tocados:

```
src/story_engine/aois/
  grammar.py                 # Refactor: dicts a sg/pl, verbo() acepta number, despachador interactiva_oracion, wrappers deprecated, main() demo actualizado
  text_generator.py          # Caller: simplificar a interactiva_oracion(list(characters.values())); elimina bug de cap a 3 chars

tests/unit/story_engine/aois/
  test_grammar_coverage.py   # Extender: toda tupla real tiene sg+pl
  test_grammar_conjugation.py  # NUEVO: invariantes de despacho (n=1→sg, n=2→sg+complemento, n>=3→pl) + ~5 golden tests literales

docs/specs/2026-05-23-grammar-verb-conjugation/
  spec.md plan.md tasks.md   # SDD
  (notas.md)                  # opcional
```

Sin archivos nuevos en `src/`. Sin migraciones. Sin tocar `frontend/`. Sin tocar `interleaving_experiments.json`.

## Estilo de código

### Forma del dict y de `verbo`

```python
from typing import Literal

VerbForm = Literal["sg", "pl"]

FALLBACK_VERBO: dict[VerbForm, str] = {
    "sg": "realiza una acción en",
    "pl": "realizan una acción en",
}

VERBOS_POR_ATOM: dict[tuple[str, ...], dict[VerbForm, str]] = {
    ("JOURNEY", "Out", "Departure"): {"sg": "parte", "pl": "parten"},
    ("JOURNEY", "Back", "Return"): {"sg": "regresa", "pl": "regresan"},
    # ... (43 entradas en total)
    ("RELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian"): {"sg": "es impedido", "pl": "son impedidos"},
    ("RELENTING GUARDIAN", "Solution", "RelentingGuardian"): {"sg": "logra convencer", "pl": "logran convencer"},
    # ...
}


def verbo(aoi: str, span: str, atom: str, number: VerbForm = "sg") -> str:
    """Retorna el verbo según el AOI, span, atom y número (sg/pl)."""
    entry = VERBOS_POR_ATOM.get(
        (aoi, span, atom),
        VERBOS_POR_ATOM.get((aoi, span), FALLBACK_VERBO),
    )
    return entry.get(number, FALLBACK_VERBO[number])
```

### Despachador

```python
def interactiva_oracion(aoi: str, span: str, atom: str, heroes: list[str]) -> str:
    """Genera la oración correcta según len(heroes).

    Reglas:
        len == 1 → singular: "X verbo objeto."
        len == 2 → singular con complemento: "X verbo objeto Y." (Y va al final)
        len >= 3 → plural coordinado: "X, Y y Z verbo objeto."
    """
    if not heroes:
        raise ValueError("interactiva_oracion requiere al menos 1 hero")

    if len(heroes) == 1:
        partes = [sujeto(heroes[0]), predicado(aoi, span, atom, number="sg")]
    elif len(heroes) == 2:
        partes = [sujeto(heroes[0]), predicado(aoi, span, atom, complemento=heroes[1], number="sg")]
    else:
        sujetos = ", ".join(heroes[:-1]) + " y " + heroes[-1]
        partes = [sujeto(sujetos), predicado(aoi, span, atom, number="pl")]

    return " ".join(partes) + "."
```

### Wrappers deprecated

```python
def oracionUnicoSujeto(aoi: str, span: str, atom: str, hero: str) -> str:
    """Genera una oración con un único sujeto.

    .. deprecated::
        Usar interactiva_oracion(aoi, span, atom, [hero]) en su lugar.
    """
    return interactiva_oracion(aoi, span, atom, [hero])
```

Idem `oracionDosSujetos` y `oracionMultipleSujetos`.

### Convenciones

- Comentarios solo cuando el WHY no es obvio (config global del proyecto).
- Type hints con PEP 604 y `Literal` cuando aporta safety.
- Mensajes de error en español, accionables.

## Estrategia de testing

### Tests existentes que se extienden

`tests/unit/story_engine/aois/test_grammar_coverage.py`:

- `test_every_real_atom_has_verbo_entry`: hoy verifica que `(aoi, span, atom) in VERBOS_POR_ATOM`. Se extiende para verificar que el valor sea un dict con ambas keys `sg` Y `pl`, y que ambos valores sean strings no vacíos.
- `test_grammar_has_no_dead_entries`: sin cambios estructurales — la firma del dict cambia pero el invariante "no hay keys que apunten a atoms inexistentes" sigue válido.

### Tests nuevos

`tests/unit/story_engine/aois/test_grammar_conjugation.py`:

1. **Invariantes de uso** (parametrizados sobre los 43 atoms):
   - `verbo(aoi, span, atom, number="sg") != verbo(aoi, span, atom, number="pl")` para todos los atoms reales (ninguna entrada tiene sg == pl por accidente; si algún verbo es invariante en español, se documenta como excepción explícita en una whitelist).
   - `verbo(aoi, span, atom, number="sg")` no termina en `"n"` para verbos en presente regulares (heurística defensiva).
2. **Invariantes del despachador**:
   - `interactiva_oracion(..., heroes=["X"])` contiene `verbo(..., "sg")`.
   - `interactiva_oracion(..., heroes=["X", "Y"])` contiene `verbo(..., "sg")` y `"Y"` al final.
   - `interactiva_oracion(..., heroes=["X", "Y", "Z"])` contiene `verbo(..., "pl")` y `"X, Y y Z"`.
   - `interactiva_oracion(..., heroes=[])` levanta `ValueError`.
3. **Regression golden tests** (~5 literales):
   - `test_a4_regression`: `interactiva_oracion("...", "...", "...", ["Aurelia", "Teo", "Nora"])` produce un string con `"Aurelia, Teo y Nora"` y verbo en plural — sin `"conoce a"` singular.
   - `test_simetric_regression_singular_with_plural_only_verb`: `oracionUnicoSujeto("RELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian", "Aurelia")` produce `"Aurelia es impedido ..."` (sg), no `"son impedidos"`.
   - `test_couple_wedding`: `interactiva_oracion("RELENTING GUARDIAN", "Joining", "Wedding", ["Aurelia", "Teo"])` produce un output con `"se casa con Teo"` (preservando semántica 2-chars).
   - `test_wrapper_unico_sujeto_backcompat`: `oracionUnicoSujeto("JOURNEY", "Out", "Departure", "Ana") == "Ana parte hacia lo desconocido."`.
   - `test_wrapper_multiple_sujetos_backcompat`: `oracionMultipleSujetos("TASK", "TaskSet", "DifficultTask", "Ana", "Beto", "Cora")` contiene `"Ana, Beto y Cora"` y verbo plural.

### Sin tests

- Sin tests de integración con LLM (los tests existentes ya mockean).
- Sin tests de género (out of scope).
- Sin dict-gold paralelo (descartado en PR #73 por costo de mantenimiento).

**Suite esperado**: `tests/unit/ -m "not slow"` → 334 actuales + ~10 nuevos (incluyendo los parametrizados) = ~344 passed / 0 failed.

## Límites

- **Siempre**:
  - Correr `pytest tests/unit/story_engine/aois/ -v` y `pytest tests/unit/ -m "not slow"` antes de cada commit.
  - `ruff check` + `ruff format` sobre archivos tocados.
  - Conventional Commits (`fix`, `refactor`, `test`), sin trailer `Co-Authored-By`.
  - Author `lucho.capretti@gmail.com`.
- **Preguntar primero**:
  - Si algún verbo del léxico tiene `sg == pl` legítimo en español (ej. verbos invariantes) — decidir si va a una whitelist o se documenta.
  - Si la migración de `text_generator.py` rompe algún test de mode 2/3/4 cuya cadena de generación cambie de output (lo más probable es que sí cambien outputs literales — si hay un test que asertea texto literal, decidir si se actualiza o se preserva).
  - Si aparece un AOI/atom donde la regla `len==2 ⇒ sg+complemento` produce un output narrativamente incoherente (ej. atoms simétricos donde ambos chars deberían coordinar).
- **Nunca**:
  - Tocar archivos fuera de `src/story_engine/aois/` + `tests/unit/story_engine/aois/`.
  - Cambiar signatures de `verbo`/`objeto` de forma que rompan tests existentes (extender con kwarg opcional `number="sg"` para preservar default).
  - Borrar los 3 wrappers `oracionUnicoSujeto/DosSujetos/MultipleSujetos` (queda como cleanup futuro post-deprecación).
  - Agregar dependencia externa de conjugación (mlconjug3 etc).
  - Skipear hooks ni firma de commits.

## Criterios de éxito

1. **`VERBOS_POR_ATOM`** tiene shape `dict[tuple[str, ...], dict[Literal["sg", "pl"], str]]` y las 43 entradas tienen ambas formas no vacías.
2. **`test_every_real_atom_has_verbo_entry`** extendido falla si alguna entrada no tiene ambas formas; pasa post-fix.
3. **`verbo(aoi, span, atom, number="sg")`** retorna el singular; con `number="pl"` retorna el plural; ambos distintos en todos los atoms reales (modulo whitelist documentada si aplica).
4. **`interactiva_oracion(..., heroes=["X", "Y", "Z"])`** produce oración con verbo plural y sujeto `"X, Y y Z"`. Specifically: `interactiva_oracion("SHIFTING LOVE", "FirstMeeting", "BoyMeetsGirl", ["Aurelia", "Teo", "Nora"])` produce un string sin la palabra `"conoce"` y con `"conocen"`.
5. **`oracionUnicoSujeto/DosSujetos/MultipleSujetos`** siguen exportadas, marcadas `@deprecated` en docstring, y delegan a `interactiva_oracion`.
6. **`text_generator.py`** importa solo `interactiva_oracion` y construye `list(j.characters.values())` para invocarla.
7. **Bug simétrico cerrado**: ningún test del suite falla por verbo plural con sujeto singular.
8. **Suite completo verde**: `pytest tests/unit/ -m "not slow"` → ≥344 passed / 0 failed.
9. **Lint limpio**: `ruff check` + `ruff format --check` sobre archivos tocados sin diff.
10. **Smoke manual del demo**: `python -m src.story_engine.aois.grammar` corre sin error y muestra los 3 casos (1 sujeto / 2 sujetos / 3 sujetos) con la conjugación correcta.
11. **PR contra `main`** (no contra umbrella).
12. **Audit doc actualizado**: `docs/audits/2026-05-19-aoi-grammar-system.md` marca **A4** como ✅ Resuelto en este PR con link al spec.

## Preguntas abiertas

Ninguna estructural. Las 10 decisiones de diseño quedaron cerradas en las 3 rondas de AskUserQuestion previas al SPECIFY. Posibles hallazgos durante implementación a documentar en `notas.md`:

- Verbos donde `sg == pl` legítimamente (ej. invariantes morfológicos). Estimación: 0 en el léxico actual; si aparecen, whitelist explícita.
- Casos donde la regla `len==2 ⇒ sg+complemento` produce output narrativamente incoherente para algún AOI específico. Estimación: bajo (el modelo actual ya lo aplica desde siempre vía `oracionDosSujetos`).
- Tests de mode 3/4 que aserten texto literal generado y rompan al cambiar `text_generator`. Estimación: bajo (los tests existentes mockean LLM y no asertean strings de gramática).
