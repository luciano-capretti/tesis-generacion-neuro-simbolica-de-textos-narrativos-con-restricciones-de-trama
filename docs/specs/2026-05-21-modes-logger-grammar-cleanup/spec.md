# Spec: Cleanup operacional del story_engine — logger en `modes.py`, validaciones en `generate_schema`, modernización de `grammar.py`, borrar doc UI vieja

> **Contexto**: cierra los items restantes de Tier 1 del audit [`docs/audits/2026-05-19-aoi-grammar-system.md`](../../audits/2026-05-19-aoi-grammar-system.md) que no entraron en PR #73 (A1/A2 + tests cobertura). Después de este PR, Tier 1 queda completo y la umbrella `audit/aoi-grammar-system` se puede mergear a `main`.

## Objetivo

Cuatro frentes de limpieza chicos y autocontenidos, todos backend:

1. **Logger en `modes.py`** (T1.4/T1.7): reemplazar 13 `print(...)` gigantes por `logger.debug(..., extra={...})` estructurados. Hoy un batch de 48 cuentos emite MBs de stdout que tapan logs reales; con `LOG_LEVEL=INFO` (default) quedan silenciosos y con `DEBUG` siguen siendo grepleables por agregadores.
2. **Validaciones en `generate_schema`** (T1.5): rechazar `aoi_names=[]` y `aoi_names` con duplicados con `ValueError` descriptivo en vez de devolver schema vacío / silenciosamente intercalar dos veces el mismo AOI.
3. **Modernización cosmética de `grammar.py`** (A6 + A7): `complemento: str = None` → `str | None = None`; renombrar la función pública `interactivon_oracion` → `interactiva_oracion`. Verificado que A7 no tiene callers externos (solo en el `main()` demo del mismo archivo).
4. **Borrar `docs/architecture/schema-generator-guide.md`** (T1.8): es la guía de la UI vieja (menciona `npm run dev` y rutas de otro usuario `sofic`). Sin reemplazo en este PR — la doc real del sistema (T4.1) queda para un PR siguiente que pueda referenciar al Tier 1 completo.

### User story implícita

Como dev del story_engine, cuando corro un batch de cuentos quiero que el stdout esté limpio de prompts gigantes pero que pueda subir el log level y ver los mismos datos como JSON estructurado para grepearlos. Cuando le mando un `aoi_names` mal formado a `generate_schema`, quiero un 422 claro con el problema, no un schema generado de forma silenciosamente errónea.

## Supuestos

1. **A7 es no-breaking**: `grep -rn interactivon_oracion src/ tests/ tools/` confirma que solo aparece en `grammar.py` (def + 2 invocaciones en el `main()` demo). `text_generator.py` (único importer real) no usa la función. El rename rompe el `main()` demo en el mismo archivo — se renombran también esas 2 invocaciones.
2. **Logger usa el módulo estándar de Python**: `logger = logging.getLogger(__name__)` al tope del archivo. Sin flag env nuevo (`DEBUG_LLM_PROMPTS`); el nivel del logger ya gatea la visibilidad.
3. **Granularidad del `logger.debug` en `modes.py`**:
   - Un solo `logger.debug` por bloque de prints relacionados, con `extra={...}` agrupando system_prompt + user_prompt + schema + texto_gramatical según corresponda.
   - Mantiene el mismo nivel de información que los prints actuales, pero estructurado.
4. **Validaciones en `generate_schema`**:
   - `aoi_names == []` → `ValueError("aoi_names no puede estar vacío")`.
   - Duplicados (ej. `["JOURNEY", "JOURNEY"]`) → `ValueError("aoi_names contiene duplicados: ['JOURNEY']")` con la lista de keys duplicadas en el mensaje.
   - Ambas validaciones suceden **antes** de la lookup de AOI existente (que ya raise `ValueError` por AOI no encontrado).
5. **Tests nuevos** unit:
   - `test_generate_schema_validation.py` — cubre vacío + duplicados.
   - El test de logging en `modes.py` se posterga: requiere mockear FastAPI + LLM client y eso suma complejidad. **Decisión**: para este PR alcanza con verificar manualmente que la migración print → logger.debug es **mecánica** (mismo contenido, distinto canal). Si en algún futuro PR se quieren tests de logging sobre `modes.py`, se agregan ahí.
6. **A6/A7** no requieren tests nuevos; cambios cosméticos. El suite existente debe seguir verde sin modificación.
7. **Sin tocar FE, presets, ni `interleaving_experiments.json`.** Todo backend.
8. **Branch destino del PR**: `audit/aoi-grammar-system` (umbrella). Cuando se mergee, Tier 1 queda completo y la umbrella avanza a `main` en un PR final separado.

## Stack

- Python 3.11, pytest 9.0 (`pytest-asyncio` mode auto), Pydantic 2.x.
- Sin nuevas dependencias.
- Linter: `ruff check` + `ruff format`.
- Type checker: archivos tocados (`modes.py`, `schema_generator.py`, `grammar.py`) no están bajo mypy strict — mantener nivel actual.

## Comandos

```bash
# Tests del scope
docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/aois/test_schema_generator.py -v"

# Smoke completo
docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/ -m 'not slow'"

# Lint + format del scope
docker compose exec web ruff check src/story_engine/aois/grammar.py src/story_engine/aois/schema_generator.py src/story_engine/modes/modes.py tests/unit/story_engine/aois/
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format src/story_engine/aois/grammar.py src/story_engine/aois/schema_generator.py src/story_engine/modes/modes.py tests/unit/story_engine/aois/

# Verificación manual del logger en modes.py:
# (1) sin DEBUG → no spam:
docker compose exec -T -e LOG_LEVEL=INFO web bash -c "cd /app && python -c 'import logging; logging.basicConfig(level=logging.INFO); import src.story_engine.modes.modes'"
# (2) con DEBUG → emite events estructurados (verificación manual al correr un cuento real)
```

## Estructura del proyecto

Archivos tocados:

```
src/story_engine/modes/modes.py          # T1.4/T1.7: 13 print → logger.debug
src/story_engine/aois/grammar.py         # A6 (complemento: str | None) + A7 (rename)
src/story_engine/aois/schema_generator.py # T1.5: validar aoi_names vacío + duplicados
docs/architecture/schema-generator-guide.md  # BORRADO (T1.8)
tests/unit/story_engine/aois/test_schema_generator.py  # +2 tests para T1.5
docs/specs/2026-05-21-modes-logger-grammar-cleanup/
  spec.md plan.md tasks.md (notas.md)    # SDD
```

Sin archivos nuevos en `src/`. Sin migraciones. Sin tocar `frontend/`.

## Estilo de código

### Logger en `modes.py`

Patrón ya en uso en el repo (ver `src/story_engine/aois/character_assigner.py`, migrado en PR #60):

```python
import logging
# ... otros imports ...

logger = logging.getLogger(__name__)

# Antes:
# print(f"\n{'=' * 80}\n[LLM PROMPT] modo={mode_id}\nSYSTEM: {system_prompt}\nUSER: {user_prompt}\n{'=' * 80}")

# Después:
logger.debug(
    "LLM prompt enviado",
    extra={
        "mode_id": mode_id,
        "system_prompt": system_prompt,
        "user_prompt": user_prompt,
    },
)
```

Para los bloques compuestos (`PLOT SCHEMA + TEXTO DE GRAMÁTICA + PROMPT`), un único `logger.debug` por path:

```python
logger.debug(
    "Generación modo 3/gramatica",
    extra={
        "mode_id": 3,
        "method": generation_method,
        "schema": schema_with_names.model_dump(),
        "gramatica_text": simple_text,
        "system_prompt": system_prompt,
        "user_prompt": prompt,
    },
)
```

### Validación en `generate_schema`

Estilo "fail fast" con mensaje accionable:

```python
def generate_schema(self, schema_name: str, aoi_names: list[str], ...) -> PlotSchema:
    if not aoi_names:
        raise ValueError("aoi_names no puede estar vacío")
    duplicates = sorted({name for name in aoi_names if aoi_names.count(name) > 1})
    if duplicates:
        raise ValueError(f"aoi_names contiene duplicados: {duplicates}")
    # ... resto del flujo (incluyendo la validación existente por AOI no encontrado)
```

## Estrategia de testing

- **Tests nuevos**: 2 unit tests en `test_schema_generator.py` para T1.5 (vacío + duplicados). Patrón consistente con los tests existentes del archivo (PR #60).
- **Sin tests nuevos** para logger / A6 / A7: el suite existente cubre la no-regresión. Los prints siendo migrados a `logger.debug` no afectan output observable de los modos.
- **Sin tests de integración / e2e**: scope es interno al backend, sin contratos públicos cambiando.
- Suite esperado: **333 passed** (331 actuales tras PR #73 + 2 nuevos).

## Límites

- **Siempre**:
  - Correr `pytest tests/unit/ -m "not slow"` antes de commit.
  - `ruff check` + `ruff format` sobre archivos tocados.
  - Conventional Commits, sin `Co-Authored-By`.
- **Preguntar primero**:
  - Si aparece algún test que rompe por A7 (importa `interactivon_oracion`). Decidir si es bug del test o si revierto el rename.
  - Si la migración de `modes.py` deja algún path sin log equivalente (regresión de visibilidad). Decidir si re-agregar o aceptar.
- **Nunca**:
  - Reemplazar prints con `logger.info` (sería más ruido en prod que ahora). Es `debug` o nada.
  - Agregar flag env nuevo para gatear el logging — se usa el nivel estándar.
  - Tocar `text_generator.py` ni otros consumers de `grammar.py` (A7 es contained).
  - Cambiar el contrato público de `generate_schema` salvo agregar las dos validaciones nuevas (no cambian return type, no agregan args, no afectan happy path).

## Criterios de éxito

1. **0 `print(...)` en `src/story_engine/modes/modes.py`** después del PR (`grep -c "print(" src/story_engine/modes/modes.py` == 0).
2. **`logger = logging.getLogger(__name__)` declarado** en `modes.py`.
3. **`generate_schema(aoi_names=[])`** levanta `ValueError` con mensaje claro.
4. **`generate_schema(aoi_names=["JOURNEY", "JOURNEY"])`** levanta `ValueError` listando los duplicados.
5. **`grep -n "interactivon_oracion" src/` == 0 matches**; `interactiva_oracion` definido y referenciado en el `main()` demo del mismo archivo.
6. **`grep -n "complemento: str = None" src/` == 0 matches**; reemplazado por `complemento: str | None = None`.
7. **`docs/architecture/schema-generator-guide.md` no existe** en el filesystem ni en `git ls-files`.
8. **Suite completo verde**: `pytest tests/unit/ -m "not slow"` → 333 passed / 0 failed.
9. **Lint limpio**: `ruff check` + `ruff format --check` sin diff.
10. **PR contra `audit/aoi-grammar-system`** (no `main`).
11. **Tier 1 cerrado**: actualizar `docs/audits/2026-05-19-aoi-grammar-system.md` marcando A6, A7, T1.4, T1.5, T1.7, T1.8 como ✅ Resuelto.

## Preguntas abiertas

Ninguna estructural. Las decisiones de diseño (logger.debug sin env flag, ValueError estricto en duplicados, borrar doc UI sin reemplazo en este PR) quedaron documentadas en los supuestos.

Posibles hallazgos durante implementación:

- Si algún test del suite usa `interactivon_oracion` por nombre, decidir entre revertir el rename o actualizar el test. La búsqueda previa no encontró ninguno, así que es improbable.
- Si la signature `complemento: str | None = None` rompe algún test que pasaba `None` explícito y dependía del comportamiento del default (no debería — Python no distingue), se documenta en `notas.md` y se evalúa.
