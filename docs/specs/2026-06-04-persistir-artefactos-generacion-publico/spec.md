# Spec — Persistir prompt ensamblado + respuesta cruda del LLM

**Rama:** `persistir-artefactos-generacion-publico`
**Fecha (SPECIFY):** 2026-06-04

## Problema

Cada generación de cuento (flow público de pares y flow de requerimiento) construye
y envía al LLM un **prompt ensamblado** (system + user, con los bloques XML, las
reglas de aislamiento, el AOI background y el plot schema serializado adentro) y
recibe una **respuesta del SDK** del proveedor. Hoy:

- El prompt ensamblado se **descarta**: solo va a un `logger.debug` que en prod (nivel
  WARNING) ni se emite.
- La respuesta del proveedor se **normaliza** a `LLMCompletion` (text + finish_reason +
  3 contadores de tokens) y el resto del objeto (usage detallado, ids,
  system_fingerprint, safety ratings) se pierde.

Para investigación/auditoría queremos que **todo lo que se genera** quede guardado en
la base con buena estructura.

> Nota: el `plot_schema` (modos 3/4) **ya se persiste** hoy en
> `story_generations.plot_schema_json`. El modo 0 no genera plot_schema (por diseño).
> Esta tarea cubre el gap restante: el prompt y la respuesta cruda.

## Objetivo

Persistir, por cada generación, el prompt ensamblado (system + user) y la respuesta
cruda del LLM, sin engordar la tabla raíz `story_generations` ni su
`llm_response_json`.

## Decisiones

- **Tabla satélite 1:1** `story_generation_prompts` (mismo patrón que `story_features`),
  FK única a `story_generations` con `ON DELETE CASCADE`. Mantiene la tabla raíz liviana.
- **Respuesta cruda** = `response.model_dump(mode="json")` del SDK (pydantic en OpenAI y
  google-genai), best-effort (NULL si falla o en streaming).
- **Alcance:** ambos flujos — evaluador público (`pairs.py`) y requerimiento
  (`generation_service.py`, sus 3 sitios de persistencia).

## Criterios de aceptación

1. Existe la tabla `story_generation_prompts` (migración reversible).
2. Tras generar un par público, hay 1 fila satélite por lado con system/user prompt,
   `llm_raw_response_json`, `generation_method` e `interleaving_strategy`.
3. Tras una generación de requerimiento (single, multi-candidate y comparación de
   interleaving), hay 1 fila satélite para el cuento persistido (el ganador).
4. `story_generations.llm_response_json` **no** crece con el prompt ni con la respuesta
   cruda (siguen viviendo solo en el satélite).
5. Si la generación no pasa por el builder estándar (modo 2) no se escribe fila satélite,
   sin romper la generación.
6. Suite unitaria verde; migración aplica y revierte limpio.
