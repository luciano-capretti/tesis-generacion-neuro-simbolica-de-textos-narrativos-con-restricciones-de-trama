# Spec: Documentación final del refactor `refactor/db-restructure`

## Objetivo

Cerrar el ciclo `refactor/db-restructure` con un PR de **documentación pura** sale-listo-para-mergear-a-main. Dos artefactos:

1. **`docs/architecture/database.md` reescrita end-to-end**: el doc actual fue evolucionando en cada sub-PR (DB1..DB4 + NORM1..4) y quedó como un changelog en vez de una referencia. Reescribirlo desde cero como referencia útil — alguien que abre el repo por primera vez debe poder entender el schema completo, las decisiones, y dónde mirar.

2. **PR body polished**: el merge a `main` de `refactor/db-restructure` es el cierre del refactor más grande del proyecto. El PR body debe estar pensado: resumen ejecutivo, qué cambió por dominio, decisiones clave, métricas de antes/después, qué tests defienden el invariante, qué cerrar después.

**Outcome buscado**: alguien que mira `main` después del merge puede:
- Leer `docs/architecture/database.md` y entender el schema sin necesidad de hacer git log.
- Leer el body del PR y entender la magnitud + decisiones del refactor sin abrir cada sub-PR.
- Encontrar referencia clara de la política de normalización + criterios para futuras decisiones de schema.

## Scope

### Incluido

- Reescribir `docs/architecture/database.md` (no es un patch — es rewrite con estructura nueva).
- Verificar consistencia con código real: cada tabla/columna/CHECK/index del doc debe matchear con SQLAlchemy models + alembic migrations actuales.
- Actualizar links cruzados en `docs/README.md`, `CLAUDE.md`, `README.md` raíz si quedaron desactualizados post-refactor.
- Body del PR de merge `refactor/db-restructure → main` escrito y pulido (sin disparar el merge — esperar OK).

### Excluido

- Migrations nuevas (el refactor schema está cerrado).
- Cambios de código (solo docs).
- Cambios en tests (el bucket `tests/unit/db/` ya cubre los invariantes — CO-10 sigue pendiente como follow-up).

## Auditoría de la doc actual

`docs/architecture/database.md` (348 líneas, post-NORM4):
- Estructura: header → diagrama ER → dominios/tablas → tipos custom (ENUMs) → CHECK constraints → invariantes → soft-delete → migrations CO-7 → migrations NORM → política de normalización → validación JSONB → carry-over cerrado.
- **Problema 1**: la sección "Migrations CO-7 (0015..0025)" y "Migrations de normalización profunda" suman ~50 líneas que documentan **process** (qué PR hizo qué), no **schema**. Eso lo cuenta git log + carry-over.md.
- **Problema 2**: tabla de soft-delete duplica info que ya está en cada sección de tabla.
- **Problema 3**: el diagrama ER vive en la línea 18 pero las tablas se documentan recién en línea ~50; el lector hace scroll innecesario.
- **Problema 4**: no hay un "TL;DR" / "cómo encontrar X" arriba.
- **Problema 5**: falta una vista por dominio (auth, stories, evaluation, admin) que mapee al layout `src/domains/`.

## Estructura propuesta de `database.md` reescrita

```
1. TL;DR (5 líneas: cuántas tablas, qué dominios, qué PG features se usan)
2. Cómo leer este doc / dónde buscar X
3. Diagrama ER (Mermaid) + leyenda
4. Tablas por dominio (Auth / Stories / Evaluation / Admin)
   - cada tabla: descripción 1-línea + columnas clave + FKs + invariantes
5. Tipos custom (PG ENUMs) + cómo mantenerlos sincronizados
6. CHECK constraints (tabla agregada de los 8 + dónde miran cada uno)
7. Indices (tabla agregada: cuál y por qué)
8. Soft-delete (tabla 1-línea por entidad)
9. Política de normalización (mantener la existente, es lo más valioso del doc actual)
10. Validación de payloads JSONB (existente)
11. Tests que defienden el schema (puntero a tests/unit/db/)
12. Cambios históricos (1 párrafo + link a carry-over.md + git log)
```

## Estructura del PR body

```
## TL;DR (3-5 líneas)
- Cuántas migrations, cuántas tablas nuevas, cuántas cols normalizadas,
  cuántos PG ENUMs, mypy strict 100% en N módulos, K tests verde.

## Magnitud del refactor
- Tabla antes/después con métricas concretas (cols JSONB → escalares,
  cols sin index → indexadas, etc.).

## Qué cambió (por bucket)
- 2 buckets: CO-7 (DB1..DB4, schema base) + NORM (NORM1..4, normalización profunda).

## Decisiones de diseño (las 4-5 que importan)
- Discriminator pattern en story_generations
- Política de normalización (con link al doc)
- PG ENUM vs TEXT+CHECK (cuándo cada uno)
- Audit trail JSONB sobrevive al refactor (por qué)
- mypy strict 100% como gate

## Bugs reales cazados por el refactor
- `add_generation(user_id: UUID)` mismatch con `Mapped[UUID | None]` (cazado por mypy strict, NORM3)
- Variable shadowing `desc str → desc list[...]` en pairs.py (NORM3)
- Shadowing `tuple.count(value)` vs `Row.count` (NORM4)

## Tests / verificación
- N tests unitarios verde
- bucket tests/unit/db/ defiende invariantes
- mypy 0 en 73 archivos
- ruff clean

## Carry-overs cerrados / abiertos
- ✅ CO-2, CO-7, CO-9
- 🔜 CO-10 (test CI round-trip migrations)

## Smoke validado
- 4 flujos end-to-end testeados manualmente (requerimiento, evaluator-public, edit doc, refine).

## Próximos pasos
- CO-10 cuando tenga prioridad.
```

## Supuestos

1. **Sin cambios de código** — solo docs + PR body.
2. **Sin migrations** — `refactor/db-restructure` está cerrado funcionalmente.
3. **El merge a main se hace en otra acción explícita** — este PR solo prepara la doc y el body listo.
4. **CLAUDE.md y README.md raíz solo se tocan si quedaron stale** (ej. siguen mencionando estructura pre-refactor).
5. Tiempo estimado: ~2.5h (database.md rewrite 1.5h, audit consistency 30min, PR body 30min, links cruzados 15min).

## Stack

- Markdown puro (sin tooling).
- Mermaid para el diagrama ER.
- Referencia cruzada a `src/core/db/models/`, `alembic/versions/`, `tests/unit/db/`, `docs/process/carry-over.md`.

## Comandos

```bash
# No hay build/test que correr (PR es solo docs).
# Validar consistencia leyendo modelos vs doc:
docker compose exec -T db psql -U tesis -d tesis -c "\dt"            # listar tablas
docker compose exec -T db psql -U tesis -d tesis -c "\dT"            # listar tipos custom (ENUMs)
docker compose exec -T db psql -U tesis -d tesis -c "\d <tabla>"     # detalle por tabla
```

## Estructura del proyecto

Archivos nuevos:
```
docs/specs/2026-05-18-db-restructure-docs-final/
  spec.md, plan.md, tasks.md
```

Archivos modificados:
- `docs/architecture/database.md` (rewrite end-to-end).
- `docs/README.md`, `CLAUDE.md`, `README.md` (solo si quedaron desactualizados).
- `docs/process/carry-over.md` (sanity check final).

## Estilo

- Doc en español (consistente con `docs/`).
- Identifiers técnicos en inglés (table names, column names, type names).
- Markdown con tablas + code blocks para SQL/Python.
- Encabezados navegables (estructura jerárquica clara).
- Cero referencias a PRs por número en el body del doc (eso es historia, no schema). Sí en el PR body.

## Estrategia de validación

No hay tests automatizados, pero sí checks manuales:

1. **Consistency check**: para cada tabla del doc, confirmar que existe en `src/core/db/models/` con esas columnas.
2. **PG state check**: `\d` en cada tabla muestra los mismos CHECK constraints + indices que el doc menciona.
3. **Lectura crítica**: cualquier afirmación verificable se cross-check con código (no copiar del doc viejo sin re-verificar).

## Límites

**Siempre**:
- Verificar cada afirmación factual contra código real (modelos / migrations / DB).
- Diagrama ER actualizado al estado actual (NO copiar el viejo).
- Comments WHY donde la decisión no sea obvia (por qué JSONB acá, por qué TEXT+CHECK allá).
- Reutilizar la sección "Política de normalización" que ya quedó bien en NORM4.

**Preguntar primero**:
- Si en la auditoría aparece algo que **no está documentado** ni en código ni en doc (ej. un CHECK constraint legacy sin migration trackeable).
- Si la estructura nueva del doc no le suena al usuario.

**Nunca**:
- Inventar datos (e.g. cifras de tablas o constraints sin verificar contra la DB real).
- Tocar código (test, prod, migrations).
- Mergear `refactor/db-restructure → main` sin OK explícito.
- Borrar el doc viejo sin replace (delete-then-add genera diffs ilegibles; preferir overwrite atómico).

## Criterios de éxito

- [ ] `docs/architecture/database.md` reescrita con estructura propuesta.
- [ ] Cada tabla mencionada existe en `src/core/db/models/`.
- [ ] Cada CHECK / index del doc existe en alembic migrations.
- [ ] Diagrama ER actualizado (incluye `pair_dimension_scores`, `human_evaluation_dimension_scores`, todas las cols escalares post-NORM2).
- [ ] Links cruzados en `docs/README.md` apuntan correctamente.
- [ ] PR body listo en `docs/specs/2026-05-18-db-restructure-docs-final/pr-body.md` (no en GitHub todavía).
- [ ] **NO** se mergea `refactor/db-restructure → main` — se espera OK explícito.

## Preguntas abiertas

- Ninguna. La estructura está clara; el trabajo es de scribe + audit.
