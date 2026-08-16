# Spec: Higiene léxica del story_engine — typos en `grammar.py` + tests de cobertura

> **Contexto**: items críticos del audit PR #62 (`docs/audits/2026-05-19-aoi-grammar-system.md`), Tier 1 grupo "Crítico" (A1, A2) + "Importante: red de seguridad contra regresiones" (T1.2, T1.3).

## Objetivo

Cerrar dos bugs léxicos que hoy contaminan el input que el modo `gramatica` le pasa al LLM, y agregar la red de seguridad que evita que vuelvan a aparecer cuando se incorporen nuevos AOIs, spans o atoms.

**User story implícita**: como autor del corpus, cuando agrego un `PlotAtom` nuevo a un AOI quiero que el suite de tests me avise si me olvidé de darle léxico (verbo/objeto) o perfil de personaje, en lugar de que el cuento generado salga con un fallback comodín en silencio.

### Bugs a cerrar

- **A1**: `("KIDNAPPING", "Rescue", "Rescue"): "es rescado"` → debería ser `"es rescatado"`. El typo va literal al prompt del LLM en `generation_method="gramatica"` (modos 2/3/4) y el LLM lo reproduce en el cuento.
- **A2**: `("RAGS TO RICHES", "Richness"): ""` — key con nombre incorrecto del AOI (el real es `"RAGS 2 RICHES"`) y atom inexistente. Residuo de un rename inconcluso. Borrar la línea.

### Red de seguridad

- **T1.2** (cobertura léxica): test que recorre `list_of_aoi`, expande todas las tuplas `(aoi.name, span.name, atom.name)` reales y verifica que cada tupla aparezca como key explícita en el dict de `verbos` y en el dict de `objetos` de `grammar.py`.
- **T1.3** (cobertura de perfiles): test que recorre todos los `characters={...}` de cada `PlotAtom` y verifica que cada `role` exista como key en `ROLE_ATTRIBUTE_PROFILES` (lowercase).

## Supuestos

1. A2 se resuelve **borrando** la línea (no renombrándola). El AOI `RAGS 2 RICHES` real ya tiene sus 4 atoms cubiertos (`Rags/Poverty`, `Aspiration/Aspiration`, `Transformation/Transformation`, `Riches/Reward`); no existe un atom `"Richness"`.
2. Scope = sólo A1 + A2. **No** se tocan A6 (`complemento: str = None`) ni A7 (rename `interactivon_oracion`). Esos van en un PR siguiente.
3. El test de **cobertura léxica** asume que toda tupla `(aoi, span, atom)` real debe estar como key explícita en ambos dicts (`verbos` y `objetos`). Para `objetos` se aserta presencia de la 3-tupla, NO valor no-vacío (hay objetos legítimamente vacíos en REPENTANCE / RAGS 2 RICHES). El fallback `objetos.get((aoi, span), "")` también se considera ausencia.
4. El test de **cobertura de perfiles** asume `role.lower()` como clave (consistente con `get_role_profile` que ya hace `.lower()`).
5. **No** se valida la dirección inversa (huérfanos en `ROLE_ATTRIBUTE_PROFILES`) — eso fue limpiado a mano en PR #60 y queda como cleanup futuro.
6. Branch destino del PR = `audit/aoi-grammar-system` (umbrella branch del audit), no `main`.
7. Sin cambios al frontend, al `interleaving_experiments.json` ni a presets. 100% backend/tests.
8. Tests fallan **antes** del fix (TDD): el orden de implementación pone tests primero para confirmar que detectan A1/A2.

## Stack

- **Backend**: Python 3.11, pytest 9.0 (`pytest-asyncio` mode auto), Pydantic 2.x, `pytest.ini` con `testpaths=tests/unit`.
- **Sin nuevas dependencias.**
- Linter: `ruff check` + `ruff format` (config en `pyproject.toml`).
- Type checker: `mypy` (módulos tocados — `src/story_engine/aois/grammar.py` — NO está bajo strict; mantener nivel actual).

## Comandos

```bash
# Tests del scope
docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/aois/test_grammar_coverage.py tests/unit/story_engine/aois/test_profile_coverage.py -v"

# Suite completo (smoke pre-commit)
docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/ -m 'not slow'"

# Lint + format (Python tocado)
docker compose exec web ruff check src/story_engine/aois/grammar.py tests/unit/story_engine/aois/
docker compose exec web ruff format src/story_engine/aois/grammar.py tests/unit/story_engine/aois/

# Para que los fixes/format persistan en host:
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format src/story_engine/aois/grammar.py tests/unit/story_engine/aois/
```

## Estructura del proyecto

Archivos tocados:

```
src/story_engine/aois/grammar.py         # Fix A1 + A2 (2 líneas)
tests/unit/story_engine/aois/
  test_grammar_coverage.py               # NUEVO: T1.2 cobertura léxica
  test_profile_coverage.py               # NUEVO: T1.3 cobertura de perfiles
docs/specs/2026-05-21-grammar-coverage-tests-and-typos/
  spec.md plan.md tasks.md               # SDD artifacts
```

Sin archivos nuevos en `src/`. Sin migraciones. Sin tocar `frontend/`.

## Estilo de código

Tests siguen el patrón ya usado en `tests/unit/story_engine/aois/test_character_attributes.py`:

```python
"""Tests de cobertura léxica: toda (aoi, span, atom) real debe tener entrada explícita en grammar.py."""

from __future__ import annotations

import pytest

from src.story_engine.aois.registry import list_of_aoi


def _all_aoi_span_atom_tuples() -> list[tuple[str, str, str]]:
    """Expande list_of_aoi a tuplas (aoi_name, span_name, atom_name) reales."""
    tuples: list[tuple[str, str, str]] = []
    for aoi in list_of_aoi:
        for span in aoi.plot_spans:
            for atom in span.plots_atoms:
                tuples.append((aoi.name, span.name, atom.name))
    return tuples


def test_every_real_atom_has_verbo_entry() -> None:
    from src.story_engine.aois.grammar import verbo

    missing: list[tuple[str, str, str]] = []
    for aoi_name, span_name, atom_name in _all_aoi_span_atom_tuples():
        result = verbo(aoi_name, span_name, atom_name)
        # El fallback es "realiza una acción en"; cualquier valor distinto = entrada explícita.
        if result == "realiza una acción en":
            missing.append((aoi_name, span_name, atom_name))
    assert not missing, f"Atoms sin verbo explícito en grammar.py: {missing}"
```

Convenciones:
- Comentarios solo cuando el WHY no es obvio (config global del proyecto).
- Tests parametrizados con `pytest.mark.parametrize` cuando ayudan a localizar el fallo, no obligatorio.
- Imports del SUT dentro de la función de test cuando se quiere aislar el dict actual del módulo (no necesario acá; import top-level está bien).

## Estrategia de testing

- **Unit, no integration**. Sin DB, sin LLM. Tests puramente determinísticos sobre `list_of_aoi` (data estática).
- **Localización**: `tests/unit/story_engine/aois/`. El `__init__.py` ya existe (creado en PR #60).
- **Cobertura**: 2 tests nuevos. **Esperan fallar** sobre código pre-fix (validación TDD); pasan tras aplicar A1 + A2.
- **No se mide cobertura de líneas** (no es el tipo de test que aporta esa métrica — son tests de invariante estructural).

## Límites

- **Siempre**:
  - Correr `pytest tests/unit/story_engine/aois/` y `pytest tests/unit/ -m "not slow"` antes de cada commit.
  - Correr `ruff check` + `ruff format` sobre archivos tocados.
  - Mensajes de commit en Conventional Commits (`fix`, `test`).
  - Sin trailer `Co-Authored-By`.
- **Preguntar primero**:
  - Si los tests de cobertura detectan **más** atoms o roles sin entrada de los esperados (A1+A2). Hay que decidir si se cierran en este PR o se documentan para otro.
  - Si aparece algún conflicto al fusionar contra `audit/aoi-grammar-system` (la base se mueve).
- **Nunca**:
  - Tocar archivos fuera del scope (A6, A7, otros AOIs).
  - Cambiar contratos públicos de `grammar.py` (signatures de `verbo`, `objeto`, `oracion*`).
  - Borrar entradas legítimas de los dicts.
  - Skipear hooks ni firma de commits.

## Criterios de éxito

1. **A1 cerrado**: `verbo("KIDNAPPING", "Rescue", "Rescue") == "es rescatado"` (no `"es rescado"`).
2. **A2 cerrado**: la línea `("RAGS TO RICHES", "Richness"): ""` ya no existe en `grammar.py`.
3. **`test_grammar_coverage.py` passes**: para todas las tuplas `(aoi.name, span.name, atom.name)` reales, `verbo()` devuelve un valor distinto del fallback `"realiza una acción en"` Y la tupla aparece como key explícita en `objetos` (presencia, no valor no-vacío).
4. **`test_profile_coverage.py` passes**: para todo `role` en `characters={...}` de cada `PlotAtom`, `role.lower()` es key de `ROLE_ATTRIBUTE_PROFILES`.
5. **Suite completo verde**: `pytest tests/unit/ -m "not slow"` no introduce regresiones (327 → 329 esperado).
6. **Lint limpio**: `ruff check` sobre archivos tocados sin warnings nuevos.
7. **PR apunta a `audit/aoi-grammar-system`** (no a `main`).
8. **Commit message** describe los 2 grupos (fix typos + tests de cobertura) en formato Conventional Commits.

## Preguntas abiertas

Ninguna estructural. Las 8 supuestos quedaron confirmadas en la conversación previa.

Posible hallazgo durante implementación:
- Si los tests detectan algún atom/role faltante además de A1+A2, la decisión por defecto es **documentarlo en `notas.md` y abrir issue/carry-over**, no expandir el scope del PR. Esto se confirma o reconsidera en el momento.
