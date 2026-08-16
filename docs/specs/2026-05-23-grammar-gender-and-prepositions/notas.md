# Notas de implementación

## Curación de las 43 entradas de `OBJETOS_POR_ATOM`

Criterio aplicado en T1.2 para distinguir `frase` vs `prep_complemento`:

- **`frase` no vacía, `prep_complemento=None`**: el objeto tiene contenido propio y no necesita complemento humano. Ej: `"contra su enemigo"`, `"hacia lo desconocido"`, `"la tarea"`.
- **`frase=""`, `prep_complemento="<prep>"`**: solo prep (el atom espera complemento humano). Ej: KIDNAPPING/Abduction `{"frase": "", "prep_complemento": "por"}`.
- **`frase` no vacía + `prep_complemento`**: frase fija con prep al final que espera complemento. Ej: TASK/TaskSet `{"frase": "una tarea difícil otorgada", "prep_complemento": "por"}`.
- **Ambos `""`/`None`**: objeto vacío legítimo. Ej: REPENTANCE/Transformation, RAGS 2 RICHES/Rags.

### Caso especial: DONOR/Tested/Tested

Original: `"por el donante"`. Mantenido como `frase` completa con `prep_complemento=None`. La preposición "por" no espera complemento humano porque el rol del donante ya está nombrado en la frase. Si hay complemento humano (`predicado(..., complemento="Aurelia")`), el output es `"X es probado por el donante Aurelia"` — el nombre concreto del donante queda agregado al final, sin prep extra. Aceptable.

## Bug pre-existente de PR #60 detectado por ruff

Al tocar `character_attributes.py` (T7.1: agregar `Character.gender`), ruff empezó a flagear B905 (`zip() without strict=`) en línea 232 (`assign_roles_bipartite`). Es bug pre-existente de PR #60 (commit `7c1b8bf`) — el linter no lo había detectado antes porque ningún PR posterior tocó ese archivo.

Per memory `feedback_separate_responsibilities`, bugs pre-existentes en smoke van a carry-over. Pero acá es un **lint warning que bloquea CI**, no un bug funcional. Fix mecánico aplicado (`strict=True`, 1 línea): semántica preservada (scipy.optimize.linear_sum_assignment siempre retorna arrays del mismo length por contrato), zero side-effects.

Justificación: pasar `strict=False` ocultaría el invariante; `strict=True` lo hace explícito y permitiría detectar futuros bugs si alguien rompe la garantía del contrato de scipy.

## Verbos invariantes (no van en `VERBOS_FEM_POR_ATOM`)

Los siguientes verbos NO aparecen en `VERBOS_FEM_POR_ATOM` porque no cambian por género en español:

- Presente regular sin participio: `parte`, `regresa`, `lucha`, `vence`, `recibe`, `completa`, `reacciona ante`, `usa`, `coopera`, `escapa`, `rescata`, `se ausenta`, `viola la prohibición`.
- Reflexivos no-participiales: `se reconcilia`, `se transforma`, `se arrepiente`, `se casa`.
- Periphrases con verbo principal no-participial: `desea casarse`, `logra convencer`, `intenta convencer`, `fracasa en casarse`, `cambia de amor`, `vive en pobreza`, `aspira a más`, `alcanza la riqueza`, `declara una rivalidad`.

El test `test_invariant_verb_does_not_change_by_gender` cubre el contrato: `verbo(..., gender="f")` para uno de estos cae al base masculino y produce la forma correcta sin cambios.

## Smoke funcional end-to-end (Playwright)

Antes del commit, smoke real con el usuario admin:

- **Login** con la sesión persistida del PR #76 (cookie del browser).
- **Requerimiento mode 2 + Gramática**: cuento generado OK, 0 console errors, app redirige a `/evaluacion` con el cuento renderizado.
- **Gramática intermedia verificada** (reproducción exacta del flow vía script Python con la misma config CALL TO ACTION REWARD + CONFLICT + characters Aurelia/Teo):
  ```
  character_genders side-channel: {'Aurelia': 'f', 'Teo': 'm'}
  ---
  Teo recibe un llamado a la acción de Aurelia.
  Aurelia es recompensada.
  Aurelia lucha contra su enemigo Teo.
  Aurelia vence en la batalla a Teo.
  ```
  - ✅ A5 cerrado: `"Aurelia es recompensada."` no termina en prep colgante (antes habría sido `"Aurelia es recompensado."` con A5 dependiendo de la versión).
  - ✅ Género femenino: `"es recompensada"` (no `"es recompensado"`).
  - ✅ Invariantes preservados: `lucha`, `vence` no cambian.
  - ✅ Prep correcta con complemento: `"vence en la batalla a Teo"`.

## Decisiones de diseño confirmadas durante implementación

### Importación cruzada `character_assigner ← grammar.infer_gender`

`character_assigner.py` importa `infer_gender` de `grammar.py` para populate `schema.character_genders`. La alternativa habría sido duplicar la lógica. Se mantiene una única source-of-truth.

## Ajustes post-review (commit fixup)

7 nits del reviewer aplicados después del PR inicial (review @ 2026-05-23):

### #1 — `_effective_gender` ahora infiere si `gender is None`

Asimetría detectada: `text_generator` infería género cuando faltaba en el lookup, pero el dispatcher directo (`interactiva_oracion(Hero("Aurelia"))`) defaultaba a masculino. La docstring de `Hero` decía explícitamente "None y x colapsan a m" — contradiciendo el spec original (supuesto 8: "inferencia heurística como fallback runtime cuando el caller no pasó").

Fix: `_effective_gender` ahora hace `infer_gender(h.name)` cuando `h.gender is None`. Solo `"x"` sigue colapsando a m (decisión spec). Docstring de `Hero` actualizado en consecuencia. Test nuevo `test_dispatcher_with_none_gender_infers_from_name` cubre el invariante.

### #3 — Andrea/Luca/Bautista al dict `NAMES_TO_GENDER`

3 nombres masculinos terminados en "a" agregados al dict para que el override > heurística los clasifique bien. Sigue siendo fallible (Joshua, Tobías, etc.) pero cubre los más comunes.

### #4 — Promover `_infer_gender` → `infer_gender` (sin underscore)

El prefijo `_` indica "privado al módulo". Como `character_assigner` lo importa cross-module, renombrar a `infer_gender` respeta la convención y elimina el smell. Rename mecánico aplicado en grammar.py + 2 callers + test_grammar_gender.py.

### #5 — Warning estructurado en `text_generator` si name no en `character_genders`

Edge case: si `assign_names` no asigna nombre a algún role (fallback `role_to_name.get(role, role)` devuelve el string del rol literal), text_generator infiere genero de `"villain"` → `m` → genera `"villain es secuestrado"`. Defensivo: agregar `logger.warning` estructurado con `extra={name, aoi, span, atom}` para detectarlo en CI/staging. Sin impacto en runtime salvo observability.

### #6 — Tests de asimetría `len==2` con genders distintos

3 tests nuevos en `test_grammar_gender.py`:
- `test_len_2_uses_first_hero_gender_f_then_m`: `[f, m]` → fem.
- `test_len_2_uses_first_hero_gender_m_then_f`: `[m, f]` → masc.
- `test_dispatcher_with_none_gender_infers_from_name`: valida el cambio de #1.

Sin estos tests, alguien podría romper la regla `_effective_gender(heroes[0])` (ej. mixing entre todos) y nadie se entera.

### #7 — `# type: ignore[list-item]` removido

`[]` es válido como `list[Hero]` para mypy/pyright; el ignore era overkill defensivo. Removido.

## Nits no aplicados (con justificación)

### #2 — `"el donante Aurelia"` apposición sin coma

El reviewer marca como "agramatical en español formal". En narrativa la apposición sin coma es válida (`"el donante Aurelia entregó la espada"` lee como `"el donante [llamado] Aurelia"`). La alternativa que propone (`frase="probado", prep_complemento="por"` → `"X es probado por Aurelia"`) **pierde la palabra "donante"** que es metadata semántica útil para el LLM downstream. El propio reviewer lo nota como trade-off.

Decisión: mantener `frase="por el donante"` con `prep_complemento=None`. El LLM downstream parchea la apposición sin problema.

### #8 — B905 scope creep

Aceptado por el reviewer, sin acción requerida.
