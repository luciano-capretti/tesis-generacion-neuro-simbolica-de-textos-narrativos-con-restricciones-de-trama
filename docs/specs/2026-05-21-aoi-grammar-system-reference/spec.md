# Spec: Doc real del sistema AOI/grammar — referencia descriptiva (T4.1)

> **Contexto**: cierra el item **G** del audit [`docs/audits/2026-05-19-aoi-grammar-system.md`](../../audits/2026-05-19-aoi-grammar-system.md): "no hay doc explicando el modelo teórico ni cómo se eligieron los AOIs". También es el **T4.1** del plan del audit. Reemplaza implícitamente la `schema-generator-guide.md` (doc UI vieja) eliminada en PR #74.

## Objetivo

Escribir una doc de referencia descriptiva del sistema neuro-simbólico de generación de cuentos (capa AOI + composición + léxica + modos). Audiencia: yo futuro, tribunal de tesis, dev que abre el repo por primera vez.

**Lo que debe poder hacer un lector después de leer el doc**:

- Dibujar mentalmente las 3 capas y cómo se conectan entre sí.
- Saber qué AOIs existen, qué representan narrativamente, y dónde buscarlos en el código.
- Entender las 5 estrategias de interleaving con un ejemplo concreto de output.
- Saber qué hace cada uno de los 5 modos (0..4), qué inputs requiere, qué pipeline usa.
- Saber cómo se asignan personajes a roles (2 paths: random vs por atributos).
- Saber cómo extender el léxico (verbo/objeto) cuando se agrega un PlotAtom nuevo.

**Lo que NO es objetivo** (vive en otros docs):

- Literature review (Propp / Lehnert / Riedl / Schank) → tesis escrita.
- Hallazgos del audit ni planes de mejora (Tier 2/3/4) → `docs/audits/2026-05-19-aoi-grammar-system.md`.
- Diseño experimental ni análisis estadístico → `docs/research/experiments.md`.
- Prompts vivos del sistema → `docs/prompts/prompts-live.md`.

## Supuestos

1. **Ubicación**: `docs/architecture/aoi-grammar-system.md`. Slug coincide con audit y branch.
2. **Indexación**: `docs/README.md` agrega la fila correspondiente en la tabla de `architecture/`. La fila vieja de `schema-generator-guide.md` no se restaura (ya borrada en PR #74) — la nueva la reemplaza conceptualmente.
3. **Catálogo de AOIs**: tabla resumen con los 15 (1 fila c/u: name, # spans, protagonist_role, descripción 1 línea) + **1 AOI expandido como ejemplo full** (`RAGS 2 RICHES`, porque tiene 4 spans y muestra bien el flujo). Los otros 14 quedan referenciados a `src/story_engine/aois/all_aoi/<file>.py` por nombre de archivo.
4. **Sin transcribir dicts grandes**: `ROLE_ATTRIBUTE_PROFILES`, `ROLE_ATTRIBUTE_WEIGHTS`, `VERBOS_POR_ATOM`, `OBJETOS_POR_ATOM`, `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` → describirlos en prosa con punteros al archivo. La doc no es source-of-truth de los valores; el código sí.
5. **Estrategias con ejemplo**: usar un input hipotético consistente (AOIs `A` con 3 spans, `B` con 2 spans) para mostrar los 5 outputs comparables.
6. **Sin diagramas Mermaid** — este repo no lo renderiza. Si algún flujo lo merece, caja ASCII simple.
7. **Anchors por sección** (`## 1. Modelo mental`, etc.) para que el audit y otros docs puedan linkear puntos específicos.
8. **Branch destino del PR**: `audit/aoi-grammar-system` (umbrella). Es el 3er child PR del umbrella, después de #73 y #74.
9. **Single source of truth**: cualquier dato concreto (nombre de AOI, signature de función, valor de un dict) que vaya en la doc tiene que matchear el código real verificado por grep. Sin alucinaciones.
10. **Sin tests** — doc puro, no hay código a testear. La validación es manual: re-leer y grepear cada nombre / signature contra el código.

## Stack

- Markdown sobre repo. Sin renderer especial, sin extensiones.
- Sin nuevas dependencias.

## Comandos

```bash
# Validación manual: cada nombre de AOI / función / dict de la doc existe en el código.
# Comando concreto cuando esté escrita la doc:
for sym in $(grep -oE '`[A-Z_]{3,}`' docs/architecture/aoi-grammar-system.md | tr -d '`' | sort -u); do
    grep -rn "$sym" src/story_engine/ 2>/dev/null | head -1 || echo "STALE: $sym"
done

# Linter de markdown (no hay uno configurado en el repo, así que solo visual + smoke render local):
docker compose exec -T web bash -c "cd /app && python -c 'open(\"docs/architecture/aoi-grammar-system.md\").read()'"

# Smoke suite (sin tests nuevos pero defensa contra commit roto):
docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/ -m 'not slow'"
```

## Estructura del proyecto

Archivos tocados:

```
docs/architecture/aoi-grammar-system.md   # NUEVO: doc principal (~300-450 líneas estimadas)
docs/README.md                             # Modificado: +1 fila en tabla architecture/
docs/audits/2026-05-19-aoi-grammar-system.md  # Modificado: marcar item G como ✅ + apuntar al nuevo doc
docs/specs/2026-05-21-aoi-grammar-system-reference/
  spec.md plan.md tasks.md (notas.md)     # SDD
```

Sin cambios en `src/`. Sin tests nuevos. Sin migraciones.

## Estilo de código

(No aplica — es doc.) **Estilo de la doc**:

- **Tono**: técnico, descriptivo, en español. Sin marketing (`"increíble"`, `"poderoso"`). Sin hype.
- **Header con TL;DR**: 3-5 líneas al inicio que resuman el doc completo para el lector apurado.
- **Tablas para catálogos**, prosa para flujos. Evitar listas anidadas profundas (>2 niveles).
- **Identificadores en backticks**: `AOI`, `PlotSpan`, `assign_names_by_attributes`, etc.
- **Refs a código**: `src/story_engine/aois/<archivo>.py:<linea opcional>` siguiendo la convención del audit.
- **Bloques de código con sintaxis highlight** cuando se muestra un AOI estructurado o un ejemplo de output de interleaving.
- **Sin emojis** salvo donde el repo ya los usa (ej. el audit usa ✅; lo mantengo solo si linkeo a items del audit).

Ejemplo de fragmento esperado:

```markdown
## 1. Modelo mental

El stack neuro-simbólico tiene **tres capas**:

### 1.1 Capa simbólica — AOIs

Un **AOI** (Axis of Interest) es una estructura narrativa fija definida como
datos Python en `src/story_engine/aois/all_aoi/<nombre>.py`. Cada AOI es:

\`\`\`python
AxisOfInterest(
    name="JOURNEY",
    protagonist_role="traveller",
    roles=["traveller"],
    plot_spans=[
        PlotSpan(name="Out", plots_atoms=[PlotAtom(name="Departure", characters={"traveller": "Hero"}, ...)]),
        PlotSpan(name="Back", plots_atoms=[PlotAtom(name="Return", characters={"traveller": "Hero"}, ...)]),
    ],
)
\`\`\`

Hay **15 AOIs** definidos (ver catálogo en §2).
```

## Estrategia de testing

- **No hay tests automáticos** — es doc.
- **Validación manual** en T6 (verify): grep cruzado de cada identificador de la doc contra el código (lista en el bloque "Comandos"). Cero stale refs.
- **Smoke**: `pytest tests/unit/ -m "not slow"` debe seguir 334 verde (defensa contra commit accidentalmente roto).
- **Re-lectura**: el autor (yo) re-lee el doc completo de corrido tras escribirlo para detectar inconsistencias internas, repeticiones, lagunas.

## Límites

- **Siempre**:
  - Validar que cada identificador grepe limpio contra el código.
  - Conventional Commits (`docs(...)`).
  - Sin `Co-Authored-By`. Author `lucho.capretti@gmail.com`.
  - Mantener la doc agnóstica de hallazgos/planes (esos viven en el audit).
- **Preguntar primero**:
  - Si el doc supera 500 líneas (señal de que se está volviendo libro y conviene cortar secciones).
  - Si surge la tentación de incluir secciones nuevas fuera del alcance original (ej. mini-tutorial de cómo agregar un AOI nuevo).
- **Nunca**:
  - Transcribir dicts grandes a la doc — siempre puntero al archivo de código.
  - Duplicar contenido del audit (la doc describe lo que ES; el audit describe lo que ESTÁ MAL y qué hacer).
  - Inventar nombres, signatures, AOIs, comportamientos. Si dudo, leo el código y verifico.

## Criterios de éxito

1. **Archivo existe**: `docs/architecture/aoi-grammar-system.md` con las 7 secciones definidas.
2. **Indexado en `docs/README.md`** en la tabla de `architecture/`.
3. **TL;DR al inicio** de 3-5 líneas.
4. **Catálogo de los 15 AOIs** completo en tabla resumen + 1 AOI expandido como ejemplo.
5. **Las 5 estrategias** descritas con ejemplo de output sobre input hipotético consistente.
6. **Los 5 modos (0..4)** descritos con tabla de inputs/pipelines.
7. **Cero stale refs**: `grep -oE` de identificadores en backticks → todos existen en el código.
8. **Audit doc actualizado**: item G marcado ✅ con link al nuevo doc.
9. **Suite verde**: `pytest tests/unit/ -m "not slow"` sigue en 334.
10. **PR contra `audit/aoi-grammar-system`** (no `main`).
11. **Doc entre 300 y 500 líneas** (regla de pulgar — más es señal de scope creep, menos es señal de superficialidad). Si se sale del rango se documenta el porqué en `notas.md`.

## Preguntas abiertas

Ninguna estructural. Decisión clave (tabla resumen + 1 AOI expandido vs los 15 detallados) ya tomada en los supuestos.

Posibles hallazgos durante implementación:

- Si al describir alguna estrategia o modo descubro que el código tiene un comportamiento que no había notado en el audit (edge case no documentado), lo agrego al doc como observación factual y, si es bug, lo anoto en `notas.md` para evaluar abrir issue/carry-over.
- Si encuentro un AOI con metadata desincronizada (descripción que dice X pero el código hace Y), lo reporto en `notas.md` y queda abierto como cleanup futuro — no se mete en este PR (memoria `feedback_separate_responsibilities`).
