# Plan: Rediseño v2 · Requerimiento y Evaluadores

Plan técnico para el [spec](./spec.md). Scope cerrado: **fichas de modo** (compartidas Req/Ev) +
**dial de temperatura** (Req). Sin backend.

## Componentes y dependencias

```
ModeCards (nuevo, compartido)
  └─ usado por: Requerimiento/parts/ConfigStep  (5 fichas)
                Evaluadores/parts/ModoStep       (2 fichas)
TemperatureDial (nuevo)
  └─ usado por: Requerimiento/parts/ConfigStep
i18n (es/en): req.modeCard.eyebrow ("Modo {{n}}" / "Mode {{n}}")
              polos del dial: reusar req.fields.temperatureHint (ya codifica 0/2);
              si hace falta rótulo corto → req.fields.temperatureMin/Max
modeNames (existente): split "·" → { name, tagline }   (sin keys nuevas de contenido)
```

### A. `ModeCards` (componente compartido, nuevo)

- Archivo `frontend/src/components/ModeCards.tsx` + `ModeCards.stories.tsx`, re-export en
  `components/index.ts`.
- Contrato:
  ```ts
  type ModeCardOption = { id: string; eyebrow: string; name: string; tagline: string };
  interface ModeCardsProps {
    value: string;
    onChange: (id: string) => void;
    options: ModeCardOption[];
    ariaLabel: string;
    className?: string;   // grid-cols del consumidor (Req 5, Ev 2)
  }
  ```
- Estructura DOM fiel al prototipo `.modes/.mode`:
  - root `div role="radiogroup" aria-label`.
  - por opción: `div role="radio" aria-checked={value===id} tabIndex={value===id?0:-1}` con
    `onClick` y teclado (Enter/Space → onChange; flechas opcionales para mover foco — mínimo
    Enter/Space como en `FlowCard`).
  - contenido: eyebrow mono (`Modo N`), nombre `font-display`, tagline `text-xs`/`text-ink-soft`.
  - estado checked: borde `border-ink` + barra `before:bg-accent` (mismo lenguaje que la ficha
    activa de `AoisStep`), tokens del DS. `motion-reduce` en transiciones.
- a11y: roving tabindex básico (el checked es el tabbable); `aria-checked`; foco visible.

### B. `TemperatureDial` (nuevo, Req)

- Archivo `frontend/src/components/TemperatureDial.tsx` + `.stories.tsx`, re-export en index.
- Contrato:
  ```ts
  interface TemperatureDialProps {
    value: number; onChange: (v: number) => void;
    min?: number; max?: number; step?: number;     // default 0,2,0.1
    minLabel: string; maxLabel: string;             // "determinista" / "creativo"
    valueLabel?: string;                            // p. ej. "Temperatura"
  }
  ```
- `<input type="range">` estilado con tokens (track + thumb), polos a los costados
  (`temp__lbl`), valor en vivo (`temp__v`) en el label. `aria-labelledby`/`aria-valuetext`.
- Mantiene el binding al form: `value` = `temperature` (number), `onChange` setea number finito
  (preserva el guard actual `Number.isFinite(...) ? next : 0.7`).

### C. Integración en `ConfigStep` (Requerimiento)

- Reemplazar el `Field.Root` de **modo** (hoy `SelectDropdown`) por `ModeCards`, derivando
  `options` desde `modeOptions`/`options.modes` + split de `req.modeNames.${id}`. Mantener la
  descripción larga (`mode0Caption`/`mode1Caption`/`modeHelpText`) **debajo** de las fichas.
- Reemplazar el `Field.Root` de **temperatura** (hoy `Input type=number`) por `TemperatureDial`.
- `model`/`judgeModel`/`genMethod`/`strategyBase` quedan igual.

### D. Integración en `ModoStep` (Evaluadores)

- Reemplazar el `SegmentedToggle` por `ModeCards` con 2 opciones (Riedl/Propp), grid de 2
  columnas. Mantener `req.modeDesc.${mode}` debajo.

### E. i18n

- Agregar `req.modeCard.eyebrow` (es: "Modo {{n}}", en: "Mode {{n}}").
- Polos del dial: si el `temperatureHint` no alcanza como rótulo corto, agregar
  `req.fields.temperatureMin`/`temperatureMax`. Paridad es↔en.

## Orden de implementación

Secuencial por dependencia (los consumidores dependen de los componentes nuevos):

1. **Fase A** — `ModeCards` + story + i18n eyebrow.
2. **Fase B** — `TemperatureDial` + story + (i18n polos si hace falta).
3. **Fase C** — integrar en `ConfigStep` (Req): modo + temperatura.
4. **Fase D** — integrar en `ModoStep` (Ev): modo.
5. **Fase E** — verificación: `tsc -b --force`, stories, i18n parity, build+serve, Playwright en
   ambas pantallas (seleccionar modos, mover dial, dark mode, generar → payload OK).

A y B son independientes entre sí (podrían ir en paralelo), pero se hacen en orden para
checkpoints limpios. C y D dependen de A (y C de B).

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| `reqv2.css` ausente → ambigüedad de medidas exactas | Traducir al DS v2 con tokens/escala; reusar el lenguaje de la ficha activa de `AoisStep` para coherencia. |
| Split de `req.modeNames` por "·" frágil si una traducción no trae "·" | Fallback: si no hay "·", usar el string completo como `name` y tagline vacío. Test en story. |
| a11y de radiogroup (foco/teclado) peor que el `SelectDropdown`/`SegmentedToggle` actual | Seguir el patrón `FlowCard` ya auditado: `role=radio`, `aria-checked`, Enter/Space, foco visible, roving tabindex. |
| Romper el binding `temperature` (number) del form | `TemperatureDial` emite number con el mismo guard; story cubre el rango. |
| Regresión en `activeStepKeys`/validación al cambiar el control de modo | El control sólo cambia presentación; `onChange` setea el mismo `field.value`. Smoke en los 5 modos. |
| Quedan `SelectDropdown`/`SegmentedToggle` sin uso | Verificar otros consumidores antes de tocar nada; **no** se borran (siguen usándose en otros lados). |

## Checkpoints de verificación

- Tras A y B: `tsc -b --force` limpio + stories nuevas verdes.
- Tras C y D: build+serve, smoke manual de ambas pantallas, i18n parity 0.
- Final: Playwright (login local) — fichas seleccionables y reflejadas en aside/recibo/drawer;
  dial mueve y persiste; dark mode; generar arma payload correcto en Req y Ev.

## Artefactos a commitear (un solo commit, al cerrar TASKS)

- `docs/specs/2026-06-11-14-req-evaluadores/{spec,plan,tasks}.md`
- `audit/design_handoff_tesis/prototipos/14-RequerimientoV2.html`
- `audit/design_handoff_tesis/prototipos/15-EvaluadoresV2.html`

(No se commitea `assets/screenshots/`.) Luego: push → `gh pr create` (base
`design/audit-home-requerimiento`) con descripción de lo que se va a hacer → IMPLEMENT por fases.
