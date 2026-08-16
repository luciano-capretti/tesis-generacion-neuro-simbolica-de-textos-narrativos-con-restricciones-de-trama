# docs/

Documentación del proyecto. Buscá el tema acá antes de abrir archivos sueltos.

## Mapa

### [`architecture/`](architecture/) — Cómo está hecho el sistema

| Doc | De qué trata |
|---|---|
| [`database.md`](architecture/database.md) | Tablas PostgreSQL y cuándo se escriben. |
| [`database-er-full.md`](architecture/database-er-full.md) | Diagrama ER (Mermaid) de las 19 tablas con columnas, tipos y constraints. |
| [`evaluator-data.md`](architecture/evaluator-data.md) | Qué se guarda cuando un evaluador anónimo usa el flow público. |
| [`aoi-grammar-system.md`](architecture/aoi-grammar-system.md) | Stack neuro-simbólico: AOIs, estrategias de composición, modos y léxico. |
| [`design.md`](architecture/design.md) | Design system del frontend. |

### [`prompts/`](prompts/) — Todo lo del LLM

| Doc | De qué trata |
|---|---|
| [`prompts-live.md`](prompts/prompts-live.md) | Snapshot del estado actual de los prompts enviados al modelo. |
| [`prompts-evaluador-publico.md`](prompts/prompts-evaluador-publico.md) | Prompts del flujo público (modos 0/3/4) instanciados con un caso real. |
| [`prompt-engineering.md`](prompts/prompt-engineering.md) | Auditoría + decisiones cerradas + plan de mejoras. |

### [`research/`](research/) — Tesis

| Item | De qué trata |
|---|---|
| [`experiments.md`](research/experiments.md) | Diseño experimental: 12 experimentos, 3 tramas × 4 corridas. |

### [`operations/`](operations/) — Operar / runbooks

| Doc | De qué trata |
|---|---|
| [`admin-recovery.md`](operations/admin-recovery.md) | Cómo recuperarte si perdés acceso admin. |

### [`specs/`](specs/) — SDD por feature

Una carpeta por feature: `YYYY-MM-DD-<slug>/` con `spec.md`, `plan.md`, `tasks.md`.
Ver [`specs/README.md`](specs/README.md) para la convención.
