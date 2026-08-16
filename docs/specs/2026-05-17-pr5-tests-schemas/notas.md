# Notas — PR 5

## Decisiones live

### N1 — Test DB: pivot de testcontainers a "ephemeral database en el postgres existente"

**Fecha**: 2026-05-17.

**Problema**: testcontainers (decisión del SPEC) intenta levantar un contenedor postgres sibling desde adentro del contenedor web. El web no tiene `/var/run/docker.sock` montado y en Windows + Docker Desktop el setup es complicado (named pipe en vez de socket).

Error reproducible:
```
docker.errors.DockerException: Error while fetching server API version:
('Connection aborted.', FileNotFoundError(2, 'No such file or directory'))
```

**Pivot**: usar el postgres del docker compose (`tesis_db` service, hostname `db`) como **host del cluster**, pero creando una database aislada `tesis_test_<random>` por sesion pytest. La database `tesis` (donde el user tiene sus cuentos) **nunca se toca** — solo se crea/dropea una database peer dentro del mismo cluster postgres.

Trade-off vs testcontainers:
- ✅ Cero docker-in-docker. Funciona desde el web container sin permisos extra.
- ✅ Mismo postgres 16, mismo JSONB / indices parciales / etc.
- ✅ Respeta `feedback_db_safety`: `tesis_db` named database intocada.
- ✅ Boot ~1s (CREATE DATABASE) vs ~3s testcontainer pull + start.
- ⚠️ Si dos sesiones pytest corren en paralelo, ambas crean databases distintas en el mismo cluster — OK gracias al UUID en el nombre.
- ⚠️ Drop al final del session fixture; si pytest crashea sin teardown, queda una database huerfana en `tesis_db`. Mitigacion: cleanup script bash que lista `tesis_test_*` y las dropea (out of scope para PR 5).

**Aplicacion**: `tests/unit/conftest.py` -> `postgres_container` fixture pasa a usar `_create_test_database()` que conecta a `db:5432/postgres`, hace `CREATE DATABASE tesis_test_<uuid>`, corre `alembic upgrade head`, yieldea, y al finalizar `DROP DATABASE`. El nombre del fixture se mantiene por compat.

**Spec impact**: `spec.md` queda con "Postgres via testcontainers" pero la realidad de implementacion es la variante de arriba. Documentar como N1 acá.

---

### N2 — Bug latente en `alembic/env.py`: ignoraba `config.set_main_option("sqlalchemy.url")`

**Fecha**: 2026-05-17.

Encontrado durante R5.2.6: el fixture pytest seteaba `cfg.set_main_option("sqlalchemy.url", test_url)` pero las migrations corrian contra `settings.database_url` (el dev DB), porque `env.py:36` siempre hacia `configuration["sqlalchemy.url"] = get_url()` que devolvia `settings.database_url`.

Tests fallaban con `relation "users" does not exist` porque la DB de tests quedaba vacia, mientras `tesis` (dev) recibia las migrations (que ya las tenia).

**Fix**: `env.py` ahora chequea `config.get_main_option("sqlalchemy.url")` y solo cae a `settings` si no esta seteado. `alembic.ini` limpio del placeholder `driver://...`.

---

### N3 — Pivot del fixture `db_session`: de SAVEPOINT a TRUNCATE

**Fecha**: 2026-05-17.

El patron SAVEPOINT + event listener `after_transaction_end` (estandar SQLAlchemy 2.0 docs) tiene una interaccion fragil cuando una session acumula dos commits consecutivos sobre objects pre-creados via factory: SQLAlchemy marca esos objects como "deleted" aunque el row sigue existiendo. Disparo `ObjectDeletedError` en `test_promote_noop_returns_200_with_admin_true`.

**Pivot**: cada test TRUNCATE-ea todas las tablas de dominio al inicio. Simple, predecible, cero edge cases. Overhead +3.6s en suite de 30 tests con DB (aceptable, total ~7s para suite de 64 al hacer el cambio).

Implementacion: `_truncate_all_tables()` consulta `pg_tables` dinamicamente y excluye solo `alembic_version`. Auto-adapta a tablas nuevas.

---

### N4 — Acoplamiento inverso latente en src/domains/stories/services/story/

**Fecha**: 2026-05-17.

Encontrado al integrar tests en R5.3.4-3.8: 4 archivos (`normalization.py`, `pairs.py`, `generation_service.py`, `helpers.py`) importaban `StoryRequest` y schemas de characters desde `src.api.global_schemas`. Esto violaba R3.4 (regla: `src/domains` no importa `src/api`) y disparaba **circular imports** al cargar el modulo aislado via pytest.

**Fix**: repointar a `src.story_engine.{schemas, aois.schemas}` donde realmente viven los simbolos post-R4.13.b. Smoke pair-type-gate verde post-cambio.

---

### N5 — R5.4 (schema split): pivot a SOLO auth, dejar StoryRequest intacto

**Fecha**: 2026-05-17.

**Auditoria de los 22 fields de `StoryRequest`** (R5.4.1) — busque cada field en `frontend/src/`, `src/`, `experiments/`, `scripts/`:

| Field | FE manda | Backend usa | Decision |
|---|---|---|---|
| plot | ✅ | ✅ todos los modos | KEEP |
| story_title | ✅ | ✅ persistencia disk | KEEP |
| genre | ✅ | ✅ prompts | KEEP |
| arc | ✅ | ✅ prompts | KEEP |
| characters | ✅ | ✅ todos los modos | KEEP |
| temperature | ✅ | ✅ LLM client | KEEP |
| max_tokens | ✅ | ✅ LLM client | KEEP |
| model | ✅ | ✅ resolve_model | KEEP |
| judge_model | ✅ | ✅ resolve_judge_model | KEEP |
| mode | ✅ | ✅ resolve_mode | KEEP |
| experiment_id | ✅ | ✅ presets | KEEP |
| aois | ✅ Requerimiento/Evaluadores | ✅ modes 3/4 | KEEP |
| interleaving_strategy | ✅ | ✅ generation_service | KEEP |
| character_descriptions | ✅ | ✅ mode 3 | KEEP |
| character_attributes | ✅ | ✅ mode 4 | KEEP |
| **aoi_names** | ✅ Requerimiento:176, Evaluadores:163 | ✅ mode1:17, mode2:60 | KEEP (NO duplicado de `aois`: mode 1/2) |
| **strategy** | ✅ Requerimiento:177, Evaluadores:161 | ✅ mode1:18, mode2:67 | KEEP (NO duplicado de `interleaving_strategy`: mode 1/2) |
| generation_method | ✅ Requerimiento:178 | ✅ mode 2 (gramatica/aoi_directo) | KEEP |
| num_candidates | ✅ FE | ✅ generation_service | KEEP |
| selection_policies | ✅ FE | ✅ ranking | KEEP |
| weighted_policy_weights | ✅ MisGeneraciones | ✅ ranking | KEEP |
| source | ✅ FE | ✅ persistencia + metrics | KEEP |

**Resultado**: **0 fields tienen 0 hits**. Cero candidatos a borrar bajo la politica conservadora del SPEC.

**Implicancia para R5.4.2-5**:

- ❌ **R5.4.2 (split StoryRequest -> StoryGenerationRequest/Response/Params)**: SKIP. Crear `StoryGenerationRequest` con las mismas 22 fields que `StoryRequest` solo cambia el nombre/path sin agregar valor. El "split per endpoint" tiene sentido cuando un endpoint usa subset de fields; aca `/api/story` usa **todos** porque sirve 5 modos distintos. El `Optional` no es ruido sino contrato real.

  Lo que SI hay que limpiar (otro PR): los nombres `aoi_names` vs `aois` y `strategy` vs `interleaving_strategy` son confusos — son dos pares con el mismo nombre semantico pero distinto target (mode 1/2 vs mode 3/4). Si se rebrandean (`mode12_aois`, `mode12_strategy`) hay que coordinar FE + backend + presets JSON + experiments scripts. Fuera de scope para PR 5.

- ✅ **R5.4.3 (PairEvaluationRequest/Response)**: GO. Shape chico, distinto a StoryRequest, no afecta endpoints existentes que ya usan `HumanRubricEvaluationRequest`. Lo creo como modelo nuevo para tipar mejor el contrato de `/api/public/pairs/{id}/evaluations`.

- ✅ **R5.4.4 (auth schemas a src/domains/auth/schemas.py)**: GO. Hoy viven en `src/api/schemas/auth_schemas.py`. Mover a su dominio sigue el layout post-PR 4 + permite tipar `UserMeResponse` mejor. Cambio mecanico, bajo riesgo.

- ❌ **R5.4.5 (cleanup conservador StoryRequest)**: SKIP. 0 fields para borrar segun auditoria.

**Decision final Fase 4**:
- Hacer R5.4.3 + R5.4.4 (los dos lows risk con beneficio claro).
- Skipear R5.4.2 + R5.4.5 con justificacion arriba.
- Documentar como carry-over para un PR follow-up: re-naming de `aoi_names`/`strategy` para desambiguar de `aois`/`interleaving_strategy`.
