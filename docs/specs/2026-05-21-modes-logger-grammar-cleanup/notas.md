# Notas de implementación

## Pre-flight checks (T0.1)

### R4 — Duplicados en `interleaving_experiments.json`

Resultado: **0 duplicados**. La JSON structure es `{version, description, experiments: [...]}` (no lista plana). Verificado:

```python
data = json.load(open('src/domains/evaluation/interleaving_experiments.json'))
# data["experiments"] = lista; ningún elemento tiene aois duplicados.
```

Decisión: implementar la validación de duplicados como `ValueError` estricto (sin fallback a warning + dedupe).

### R6 — Referencias a `schema-generator-guide.md`

Resultado: 3 archivos no-spec con refs reales que hay que actualizar al borrar:

1. `docs/README.md:13` — entrada del índice de docs. **Borrar fila completa**.
2. `docs/process/carry-over.md:501` — texto narrativo describiendo `architecture/`. **Quitar el `schema-generator-guide`** de la enumeración.
3. `docs/audits/2026-05-19-aoi-grammar-system.md` — el audit lo menciona en varios lugares como "doc UI vieja a borrar". **Se actualiza en T11** (audit cierre).

Refs en `docs/specs/2026-05-17-docs-restructure/*` son histórico congelado, no se tocan.

## Desfase plan vs implementación (decisión D1)

`plan.md` D1 anticipaba **5 `logger.debug`** (1 en `_generate_mode_0` + 2 en `_generate_mode_3` + 2 en `_generate_mode_4`, separando el bloque de PLOT SCHEMA + TEXTO DE GRAMÁTICA del bloque LLM PROMPT). La implementación final colapsó a **3 `logger.debug`** (1 + 1 + 1) integrando todo en un único evento por generación atómica con `extra={schema, gramatica_text, system_prompt, user_prompt}`.

Decisión tomada durante la implementación: 1 evento por generación es más natural para grepear por `mode_id`/`method` que 2 eventos parciales. Mejor diseño que lo planeado.

## Iteración post-review (commit `<next>`)

- #1 review: `gramatica_text: None` se mantiene como clave fija en el `extra={...}` del path `aoi_directo` (decisión consciente; agregado comment explicativo inline).
- #2 review: `schema_with_names.model_dump()` ahora se llama 1 sola vez por generación (subido a variable antes del if/else) en lugar de 2 (una en el path `aoi_directo` para el JSON al LLM y otra en el `logger.debug`).
- #3 review: `logger.debug` envuelto en `if logger.isEnabledFor(logging.DEBUG):` para evitar construir el `extra` dict (incluyendo el `model_dump()`) cuando `LOG_LEVEL != DEBUG`.
- #6 review: regex del test de duplicados ajustada a `r"duplicados: \['A'\]"` (más estricta), eliminado el assert redundante posterior.

