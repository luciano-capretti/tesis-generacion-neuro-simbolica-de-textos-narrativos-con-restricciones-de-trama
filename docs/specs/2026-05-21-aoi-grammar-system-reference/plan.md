# Plan: Doc real del sistema AOI/grammar

> Plan de implementación para [`./spec.md`](./spec.md). PR puramente documental: autoría de contenido + indexación + actualización del audit. Cero código, cero tests nuevos.

## Componentes y dependencias

| Componente | Tipo | Lo que necesita (lectura previa) | Lo que produce |
|---|---|---|---|
| `docs/architecture/aoi-grammar-system.md` | NUEVO | `src/story_engine/aois/all_aoi/*.py` (15 AOIs), `schema_generator.py`, `character_assigner.py`, `character_attributes.py`, `grammar.py`, `src/story_engine/modes/*.py`, `prompt_components.py`, `registry.py` | Doc de referencia de ~350-450 líneas, 7 secciones, TL;DR + catálogo + estrategias + modos + asignación + léxico + punteros |
| `docs/README.md` | Modificado | — | +1 fila en la tabla de `architecture/` apuntando al nuevo doc |
| `docs/audits/2026-05-19-aoi-grammar-system.md` | Modificado | — | Item G marcado ✅ Resuelto en PR del doc, con link al nuevo archivo |

**Insumos críticos (lectura previa al draft)**:

- Los 15 archivos en `src/story_engine/aois/all_aoi/` para construir la tabla resumen.
- `schema_generator.py:_interleave_*` para describir las 5 estrategias con precisión.
- `modes/modes.py:_generate_mode_*` + `mode0.py` + `mode1.py` + `mode2.py` para la tabla de modos.
- `character_assigner.py:assign_names` vs `assign_names_by_attributes` para la sección de asignación.
- `grammar.py` (post-PR #74) para la sección de léxico.

## Orden de implementación

Lineal. La autoría se hace en capas que el lector va a leer: alto nivel → catálogo → comportamiento → punteros. Eso ayuda a detectar inconsistencias tempranas.

```
1. T1  Lectura y notas estructuradas del código (insumos)
2. T2  Esqueleto del doc con headings y TL;DR
3. T3  §1 Modelo mental (3 capas)
4. T4  §2 Catálogo AOIs (tabla + RAGS 2 RICHES expandido)
5. T5  §3 Estrategias de interleaving (5 con ejemplo)
6. T6  §4 Modos 0..4 (tabla)
7. T7  §5 Asignación de personajes (2 paths)
8. T8  §6 Estado del léxico
9. T9  §7 Punteros y links
10. T10 Re-lectura completa + validación grep de identificadores
11. T11 Indexación en docs/README.md
12. T12 Actualizar audit (item G ✅)
13. T13 Smoke del suite (defensa contra commit roto)
14. T14 Commit único + push + PR
```

## Decisiones arquitectónicas (de doc)

### D1 — AOI ejemplo expandido: `RAGS 2 RICHES`

Alternativas consideradas:
- `JOURNEY`: 2 spans, 1 rol. Muy simple — no muestra la riqueza del modelo.
- `DONOR`: 2 spans, 4 atoms, mezcla `gift` como rol-objeto (item C2 del audit). Confunde al lector con un caso bug-pre-existente.
- `RAGS 2 RICHES`: 4 spans, 1 rol consistente (`aspirer`), nombres claros (`Rags/Aspiration/Transformation/Riches`). Post-PR #60 quedó normalizado, sin trampas. **Elegido**.
- `KIDNAPPING_PUNISHMENT`: 3 spans, 3 roles distintos. Bueno pero más complejo de explicar.

**RAGS 2 RICHES** es el balance entre suficientemente rico (4 spans para mostrar progresión narrativa) y suficientemente limpio (post-#60, sin desincronizaciones).

### D2 — Tabla de los 15 AOIs vs los 15 expandidos

Spec ya tomó la decisión. Razón resumida: 15 expandidos serían ~600 líneas que se desincronizan en cada PR de AOIs (sin test que lo enforce). Tabla resumen + 1 expandido + puntero a `all_aoi/*.py` es sostenible.

### D3 — Estrategias con input hipotético consistente

Usar siempre el mismo input para los 5 ejemplos:
- AOI `A` con 3 spans: `A.s0`, `A.s1`, `A.s2`.
- AOI `B` con 2 spans: `B.s0`, `B.s1`.

Output esperado:
- `sequential`: `[A.s0, A.s1, A.s2, B.s0, B.s1]`
- `round_robin`: `[A.s0, B.s0, A.s1, B.s1, A.s2]`
- `weighted_round_robin` (A=2, B=1): `[A.s0, A.s1, B.s0, A.s2, B.s1]`
- `random`: ejemplo posible (cualquier orden que respete intra-AOI)
- `llm`: ejemplo posible (cualquier orden, depende del modelo)

Misma entrada / outputs comparables = el lector ve la diferencia de un vistazo.

### D4 — Tabla de modos: campos

Columnas propuestas:
- `mode_id` (0..4)
- `Pipeline` (sin schema / plot_schema / interleaving comparison)
- `Inputs requeridos` (plot / aois / characters / attributes)
- `Estrategia default` (sequential / random / —)
- `generation_method default` (gramatica / aoi_directo / —)
- `Notas` (1 línea, ej. "mode 0 = baseline puro")

### D5 — Sin diagrama formal de las 3 capas

Tentación: dibujar las 3 capas con ASCII art (`AOIs → SchemaGenerator → grammar`). Decisión: NO. Prosa + bullets explica igual sin agregar ruido visual que se rompe en algunos renderers (Markdown vs raw).

### D6 — Validación post-escritura: grep de identificadores

Ejecutar el comando del spec (lista de identificadores en backticks → grep contra código). Cualquier "STALE: X" = bug en la doc, se corrige antes del commit.

## Riesgos y mitigaciones

| # | Riesgo | Impacto | Mitigación |
|---|---|---|---|
| R1 | El doc supera 500 líneas (scope creep) | Vuelve a ser "guía exhaustiva" inmantenible, como la `schema-generator-guide.md` borrada | Punto de chequeo en T10. Si pasa, evaluar qué sección recortar (típicamente: catálogo expandido de AOIs o estrategias con más prosa de la necesaria). Documentar la decisión en `notas.md`. |
| R2 | Stale ref: la doc menciona una función/AOI/dict que no existe en el código | Doc miente, pierde credibilidad | T10 incluye grep cruzado de cada identificador. Cero stale tolerado pre-commit. |
| R3 | Duplicación con el audit: termino describiendo problemas en lugar de el estado | La doc se vuelve mini-audit, contradice el espíritu de "doc descriptiva" | Self-check en T10: ningún parágrafo dice "esto está mal" / "esto debería cambiar" / "bug". Si encuentro algo así → lo muevo al audit o lo borro del doc. |
| R4 | Algún identificador del código (ej. nombre de función) cambia entre el draft y el merge | Stale ref en main | Bajo: el umbrella es estable y los próximos PRs son experimentos/instrumentación que no renombran nada del core. T10 final inmediatamente antes del commit cierra la ventana. |
| R5 | El ejemplo de RAGS 2 RICHES expandido en el doc difiere del archivo real (post-#60 + #73 + #74) | Stale + confunde al lector | T4: leer `src/story_engine/aois/all_aoi/rags2_riches.py` en el momento de escribir y citar literal, no reconstruir de memoria. |
| R6 | El audit referencia secciones del doc por anchor (`#1-modelo-mental`) que después renombro | Links rotos en el audit | Anchors definidos al inicio en T2 y NO se cambian salvo razón fuerte. T12 chequea que los anchors usados en el audit existen. |

## Checkpoints de verificación

| Checkpoint | Comando | Esperado |
|---|---|---|
| Tras T1 (lectura) | Lista mental de los 15 AOIs + signatures relevantes | Cobertura completa sin huecos |
| Tras T2 (esqueleto) | `grep -c "^## " docs/architecture/aoi-grammar-system.md` | 7 (TL;DR + 7 secciones, salvo que TL;DR sea heading de menor nivel) |
| Tras T3-T9 (contenido) | `wc -l docs/architecture/aoi-grammar-system.md` | 300-500 líneas |
| Tras T10 (validación) | Comando de grep cruzado del spec | Cero "STALE: X" |
| Tras T11 (índice) | `grep -c "aoi-grammar-system.md" docs/README.md` | ≥ 1 |
| Tras T12 (audit) | `grep -c "✅ Resuelto.*item G\|item G.*✅" docs/audits/2026-05-19-aoi-grammar-system.md` | ≥ 1 (o equivalente — el item G está en prosa, no tabla) |
| Tras T13 (smoke) | `pytest tests/unit/ -m "not slow"` | 334 passed / 0 failed |
| Tras T14 (PR) | `gh pr view <num> --json baseRefName` | `audit/aoi-grammar-system` |

## Plan de commits

**Per memoria del proyecto**: 1 solo commit con doc + audit update + SDD artifacts.

Mensaje esperado:

```
docs(architecture): doc real del sistema AOI/grammar (T4.1)

Crea docs/architecture/aoi-grammar-system.md con referencia descriptiva del
stack neuro-simbólico: 3 capas (AOIs / SchemaGenerator / grammar), catálogo
de los 15 AOIs (tabla resumen + RAGS 2 RICHES expandido como ejemplo), 5
estrategias de interleaving con outputs comparables sobre input hipotético
consistente (A=3 spans, B=2 spans), tabla de los 5 modos (0..4) con sus
pipelines e inputs, asignación de personajes (random vs Hungarian por
atributos), estado del léxico (cobertura + fallback + cómo extender),
punteros a audit/prompts/experiments.

Indexa el doc en docs/README.md (architecture/) — reemplaza conceptualmente
la schema-generator-guide.md borrada en PR #74.

Marca item G del audit como ✅ Resuelto con link al nuevo doc.

SDD artifacts: docs/specs/2026-05-21-aoi-grammar-system-reference/.

Refs: docs/audits/2026-05-19-aoi-grammar-system.md item G + Tier 4.1.
```

## Salida esperada al final del PR

- 1 commit en `docs/aoi-grammar-system-reference`.
- PR contra `audit/aoi-grammar-system` (umbrella).
- 334/0 tests verdes (sin cambios de código).
- Doc nueva en `docs/architecture/`, indexada en `docs/README.md`.
- Audit actualizado: item G ✅, link al doc.
- SDD docs en `docs/specs/2026-05-21-aoi-grammar-system-reference/`.

## Tiempo estimado

- T1 (lectura insumos): 30 min.
- T2 (esqueleto + TL;DR): 10 min.
- T3 (§1 modelo mental): 20 min.
- T4 (§2 catálogo): 45 min (lo más largo — tabla + 1 expandido).
- T5 (§3 estrategias): 30 min.
- T6 (§4 modos): 20 min.
- T7 (§5 asignación): 20 min.
- T8 (§6 léxico): 15 min.
- T9 (§7 punteros): 10 min.
- T10 (validación grep + re-lectura): 20 min.
- T11 + T12 (índice + audit): 10 min.
- T13 (smoke): 5 min.
- T14 (commit + PR): 15 min.

**Total**: ~250 min real (~4 horas), margen 60 min. Coincide con la estimación "1 día" del audit.
