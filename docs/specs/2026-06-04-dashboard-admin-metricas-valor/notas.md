# Notas de implementación

Hallazgos y decisiones tomadas durante el IMPLEMENT (no estaban en spec/plan).

## Alcance ajustado durante el trabajo

- **Correlación humano↔LaaJ: fuera.** El juez ya no corre durante la generación, así que el flujo
  del evaluador público no produce score de juez para correlacionar. Los datos de juez que existan
  son históricos/parciales.
- **Costo (pricing): descartado.** Se mantiene solo el uso de tokens (sin tabla de precios).
- **Latencia: dentro (C3).** No es columna; la query lee **solo** el top-level
  `llm_response_json->>'latency_generation_ms'`, que es donde lo guardan los pares del evaluador
  público (`pairs.py`), con guard de regex `^[0-9]+(\.[0-9]+)?$` antes del cast a float. Los modos
  3/4 guardan una latencia por candidato **anidada** dentro de `comparison_payload`; esa NO la lee
  esta métrica (quedaría como mejora futura si hiciera falta cubrir ese flujo).

## Backend

- **3 repos independientes** (`experiment_`, `collection_`, `system_repository.py`) instanciados
  directos en `admin.py` (`_experiment_repo`, etc.), igual que `_balance_repo`/`_audit`. No se
  colgaron de `AdminRepository` para no engordar esa fachada.
- **Win-rate (A1):** ganador por promedio humano de las 5 dimensiones con margen `WIN_MARGIN = 0.5`;
  el mapeo lado→modo se resuelve en Python (la aleatorización A/B hace que SQL puro sea menos claro).
  Los `modes` de salida se derivan del literal `pair_type` (`"0v3" → ["0","3"]`) para tener un orden
  de display **estable**; el conteo de wins usa los `a_mode`/`b_mode` reales.
- **A2 por método/estrategia:** solo cubre generaciones con fila en `story_generation_prompts` (las
  posteriores a esa feature); se reporta el `n` por grupo y la UI muestra "sin datos" si está vacío.
- **Tablas de pairing sin soft-delete:** `story_pairs`/`pair_evaluations` no tienen `deleted_at`, así
  que las métricas de recolección no filtran por ahí (solo `story_generations`/evals humanas lo tienen).
- **Eficiencia (pasada `simplify`):** `funnel()` deriva los totales globales del group-by;
  `tokens()` deriva `totals` de `by_model`; `failures()` deriva el global de `by_model` (se eliminó
  el helper `_counts` de un solo uso). Se ahorran 4 queries en total sin cambiar el contrato HTTP.

## Frontend

- **Hooks nuevos usan `request()` de `@/api/client`** directamente (no `get*` de `@/lib/api`), porque
  `api.legacy.ts` está deprecado para funcionalidad nueva. Tipos + hooks viven en `queries/admin.ts`.
- **`ChartCardHeader`** (`parts/ChartCardHeader.tsx`): header eyebrow+título compartido por las 7
  cards de métricas (extraído en la pasada `simplify`). `bordered` + slot `children` para la nota.
- **Reuso:** `StatCard`, `PaginationBar`, `formatDuration`/`formatShortDate` (`shared.ts`) y los
  charts de recharts (`ChartContainer`/`ChartTooltip`/`ChartLegend`) ya existentes.
- **Navegación:** tabs reagrupados por tema (Experimento/Recolección/Sistema/Usuarios/Stories);
  Pairs/Balance se movieron a Recolección; Endpoints + Actividad se embebieron en Sistema. El
  drilldown Usuarios→Actividad ahora salta al tab Sistema.
- **`DimensionBy`** se mantiene en sync a mano entre backend (`Literal`) y frontend (`type`); ambos
  llevan un comentario que apunta al otro lado (drift bajo: es un set cerrado).

## Esquema / migraciones

- **Cero migraciones, cero columnas nuevas.** Todo se calcula sobre el esquema actual, por eso
  `docs/architecture/database.md` no necesitó cambios.

## Cosas que NO se hicieron (deuda menor, aceptada)

- `evaluators()` y win-rate cargan filas a Python y agregan ahí: aceptable a escala piloto
  (cientos–miles). Si crece mucho, mover a agregación SQL.
- `latency()` corre 2 queries (por modelo + overall): los percentiles no son componibles, se dejó así.
- Sync manual de `DimensionBy` FE/BE: sin codegen; mitigado con comentarios.
