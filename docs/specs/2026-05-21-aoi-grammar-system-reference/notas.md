# Notas de implementación

## Line count: 251 líneas (debajo del rango 300-500 planeado)

El criterio de éxito #11 del spec definió rango 300-500 líneas como regla de pulgar (más = scope creep, menos = superficialidad). El doc final quedó en 251 líneas. Justificación:

- **Decisión consciente de NO transcribir dicts grandes** (`ROLE_ATTRIBUTE_PROFILES`, `ROLE_ATTRIBUTE_WEIGHTS`, `VERBOS_POR_ATOM`, `OBJETOS_POR_ATOM`): se describen en prosa con puntero al archivo. Si los hubiera transcrito, el doc sumaría ~120-150 líneas pero perdería mantenibilidad (los valores cambian, el doc se desincroniza).
- **Decisión consciente de tabla resumen + 1 AOI expandido** (RAGS 2 RICHES) en lugar de los 15 detallados: sumaría ~250-300 líneas pero también se desincronizaría en cada PR de AOIs sin test que lo enforce.

Las 251 líneas cubren las 7 secciones planeadas con densidad apropiada — cada sección es factual y sin relleno. El "under-range" es preferible a inflar artificialmente.

Si en el futuro se decide expandir el catálogo (los 15 AOIs detallados), debería ir acompañado de un test que valide consistencia doc ↔ código.

## Validación de identificadores

Grep cruzado de 25 identificadores del doc contra `src/`: 25/25 OK, 0 STALE.

Identificadores verificados: `VERBOS_POR_ATOM`, `OBJETOS_POR_ATOM`, `FALLBACK_VERBO`, `FALLBACK_OBJETO`, `interactiva_oracion`, `oracionUnicoSujeto`, `oracionDosSujetos`, `oracionMultipleSujetos`, `assign_roles_bipartite`, `linear_sum_assignment`, `DEFAULT_ROLE_PROFILE`, `ROLE_ATTRIBUTE_PROFILES`, `ROLE_ATTRIBUTE_WEIGHTS`, `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS`, `aoi_role_to_name`, `list_of_aoi`, `indice_aoi`, `PlotSchemaGenerator`, `AxisOfInterest`, `PlotSpan`, `PlotAtom`, `PlotSchema`, `CharacterAttributes`, `get_bests_aoi`, `template_prompt_generar_axis_of_interest`.

## Self-check de tono

Grep de palabras tipo "esto está mal / deberíamos / TODO / fixme / bug" en el doc: solo matches falsos positivos en texto descriptivo legítimo (la palabra "todos" matchea con `to.*do`). Ninguna afirmación de juicio propia. La doc se mantiene descriptiva; los juicios viven en el audit.
