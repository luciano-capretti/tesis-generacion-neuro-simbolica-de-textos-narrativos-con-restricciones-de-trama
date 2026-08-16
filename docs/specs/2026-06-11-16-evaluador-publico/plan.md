# Plan: Rediseño v2 · Evaluador público

Ver [`./spec.md`](./spec.md) para objetivo y criterios. Este plan define **cómo** y en **qué orden**.

## Principios

- **Re-skin, no re-arquitectura**: `EvaluatorApp.tsx` sigue siendo el shell que renderiza según `phase`.
  No se toca `useEvaluatorFlow.ts` ni los tipos. Lo que cambia es el JSX/estilos de cada fase y se
  agregan componentes de presentación nuevos en `components/evaluator/`.
- **Fidelidad al prototipo** con tokens existentes del design system v2 (sin px arbitrarios salvo que el
  proto lo exija y no haya clase de escala). Primitive `Button`, `t()` es+en, a11y del proto.
- **Implementación pantalla por pantalla** con checkpoint (commit + push + build + reporte) tras cada
  bloque verificable, en un único PR.

## Componentes y dependencias

| # | Componente | Tipo | Depende de | Notas |
|---|-----------|------|-----------|-------|
| A | `EvaluatorTopbar` (evoluciona `BrandHeader`) | nuevo/reskin | `AppMark`, `phase`, `t` | marca + where + thread + Saltar (survey) |
| B | Consigna (`Landing` reskin) | reskin in-place | `AsideBookStack`, `CharacterEditor`, `GenderToggle`, `PresetPager` | mantiene edición plot/chars |
| C | `EvaluatorGenerating` | nuevo | `useSimulatedProgress` | pantalla dedicada; lomos + 4 fases + barra/% |
| D | `ScoreGauge` + `EvaluatorRubric` | nuevo | `scoresA/B`, `setScoreA/B`, `RUBRIC_KEYS`, `t` | gauge 10-seg; **no** toca `RubricaForm` |
| E | `SendBar` | nuevo | `missing`, `canSubmit`, anillo SVG | reemplaza `SubmitBar` en el flujo público |
| F | Leer+evaluar shell (refcon, tabs A/B, "Lo leí", StoryCard) | reskin in-place | `evalPresetSnapshot`, `pair` | estado UI local para tab activo + leído |
| G | Encuesta / Gracias / Despedida | reskin in-place | sin lógica nueva | `SurveyForm`, `ThankYou`, `Farewell` |
| H | i18n | datos | — | claves nuevas es+en con paridad |

Orden de dependencia: **A → B → C → D/E → F → G**, con **H** acompañando cada bloque (las claves de cada
pantalla se agregan junto con su pantalla). D y E se hacen juntos (la sendbar vive con la rúbrica).

## Fases de implementación (cada una = checkpoint)

### Fase 0 · Paquete SDD (pre-implement)
- `docs/specs/2026-06-11-16-evaluador-publico/{spec,plan,tasks}.md` + versionar `16-EvaluadorPublico.html`.
- **Un solo commit** con las 3 fases SDD → push → `gh pr create` (base `design/audit-home-requerimiento`,
  descripción = el SDD hasta antes de implement). STOP/arranca implement tras crear la PR.

### Fase 1 · Topbar + thread (chrome) [A, H]
- `STEP_META: Record<Phase, {whereKey, index}>` en el shell (o en `constants.ts`); total de pasos = 5.
- `EvaluatorTopbar` con marca, `where` (mono uppercase), botón "Saltar" (solo `phase==="survey"`,
  `onSkip`), y el `thread` (3px, `width = (index+1)/TOTAL`, transición `--ease-out`).
- Cablear en `EvaluatorApp` reemplazando `<BrandHeader/>`. `DevPairTypeBar` queda debajo (dev).
- **Verifica**: el header se ve en todas las fases; el thread avanza; "Saltar" sólo en encuesta.

### Fase 2 · Consigna (paso 0) [B, H]
- Reskin de `Landing` al split hero/body del proto:
  - **Hero**: gradiente cálido (clase utilitaria + `--accent`/oklch del proto vía CSS si hace falta),
    eyebrow, título italic con regla, lead, pasos I/II/III, sello "anónima". Reusar `AsideBookStack`.
  - **Body**: eyebrow "Antes de generar"; trama en papel reglado **editable** (textarea reskineado);
    fichas de personaje (monograma circular + nombre + descripción editable + `GenderToggle`); CTA
    "Generar los dos cuentos →" + nota. `PresetPager` y `DevDebugPanel`/header del preset siguen dev-only.
- **Verifica**: editar trama/descr/género funciona; "Generar" pasa a `generating`; layout mobile (1 col).

### Fase 3 · Generando (paso 1) [C, H]
- `EvaluatorGenerating`: consume `useSimulatedProgress(active, "full")`. Deriva del % las 4 fases
  (`Armando consigna` / `Escribiendo A` / `Escribiendo B` / `Preparando lectura`) y la altura de los dos
  lomos (mismas reglas que el script del proto: `bookA = min(100, p*2)`, `bookB = max(0,(p-50)*2)`).
  Barra + % + checklist. `prefers-reduced-motion` ya lo respeta el hook/animaciones CSS.
- En el shell: cuando `phase==="generating"` renderizar `EvaluatorGenerating` (pantalla completa) en
  vez del progreso inline del Landing. (El Landing deja de mostrar `GenerationProgress` inline.)
- **Verifica**: al generar se ve la pantalla dedicada; al completar pasa a `evaluating`; error → toast y
  vuelve a `idle` (comportamiento del hook intacto).

### Fase 4 · Rúbrica gauge + SendBar (parte de paso 2) [D, E, H]
- `ScoreGauge`: 10 botones (primitive-friendly), `value: number|null`, `onChange(v)`, estados
  `f`(lleno)/`pk`(pico)/vacío + dashed en el primero sin puntuar; `role="radiogroup"`, `aria-label`,
  foco visible. Sin dependencia de `DotsRating`.
- `EvaluatorRubric`: por cada `RUBRIC_KEYS` una tarjeta (num + nombre + guía) con dos lados A/B; cada
  lado = chip + label + valor grande (`—`/`n` `/10`) + `ScoreGauge` + hint "Sin puntuar"/"Puntuado".
  Recibe `scoresA/scoresB` + `setScoreA/setScoreB` (mismos del shell).
- `SendBar`: anillo SVG (`stroke-dashoffset` según `done/total`), número en el centro, título
  "Faltan N…/Listo para enviar", subtítulo, botón "Enviar evaluación" (`onSubmit` → confirm dialog
  existente). Sticky bottom. Reemplaza `SubmitBar` en el shell público.
- Stories de `ScoreGauge`/`EvaluatorRubric`/`SendBar`. **No** se toca `RubricaForm`.
- **Verifica**: puntuar habilita el envío con las 10; el anillo avanza; confirm + submit → `survey`.

### Fase 5 · Leer + evaluar shell (resto de paso 2) [F, H]
- En el shell de `evaluating/submitting`: cabecera "Leé los dos cuentos"; **refcon** `<details>` con la
  consigna resumida (de `evalPresetSnapshot`); **tabs A/B** (segmented) visibles sólo en mobile, con
  estado local `activeTab`; en desktop, las dos `StoryCard` lado a lado; toggle "Lo leí" por cuento
  (estado local). Mantener `DevDebugPanel`/`PresetContextBar` (dev) y el `FolioRail` o reemplazarlo por
  el patrón del proto si aplica (decisión menor durante implement; no perder el indicador de progreso).
- **Verifica**: en mobile alterna A/B; en desktop lado a lado; refcon abre/cierra; "Lo leí" marca.

### Fase 6 · Encuesta / Gracias / Despedida (pasos 3–5) [G, H]
- Reskin de `SurveyForm` (roms I·II·III + 3 textareas + CTA + "Saltar la encuesta"), `ThankYou` (sello,
  track de meta `SESSION_GOAL`, CTAs) y `Farewell`. Sin cambios de lógica.
- **Verifica**: enviar/saltar encuesta → gracias; contador de sesión correcto; "Evaluar otro par"
  reinicia; "Terminar" → despedida.

### Fase 7 · Pulido + verificación final
- Pasada de `prefers-reduced-motion`, foco, dark theme, responsive en los breakpoints del proto.
- `tsc -b` limpio, stories verdes, paridad i18n 0/0, build docker health 200, smoke Playwright
  desktop+mobile de las 6 pantallas. Onboarding (video) abre/cierra; `HelpFab` ok.

## Riesgos y mitigaciones

- **Tocar sin querer la Evaluación autenticada**: el gauge va en componentes **nuevos** de
  `components/evaluator/`; `RubricaForm`/`DotsRating` no se importan ni modifican. Mitiga regresión.
- **Romper el modo dev** (`PresetPager`, `DevPairTypeBar`, `DevDebugPanel`): se conservan tal cual,
  sólo cambian de contenedor visual. Verificar con `VITE_EVALUATOR_DEV` en el smoke.
- **Generando como pantalla aparte**: hoy el Landing muestra el progreso inline; al moverlo, asegurar
  que el botón "Generar" sigue disparando `requestPair` y que el error vuelve a `idle` (no quedar
  atascado en la pantalla de generación).
- **Animaciones**: respetar `prefers-reduced-motion` (lomos, thread, anillo) — clases motion-reduce.
- **i18n parity**: agregar claves en es y en a la vez; correr el flatten-diff antes de cada commit.

## Checkpoints de verificación (entre fases)

Tras cada fase con cambios de FE: `pnpm exec tsc -b --force` + (si hay stories) `vitest run
--project=storybook`. Al cerrar bloques grandes: `docker compose up --build -d` + health 200 + mirada
en vivo desktop/mobile. Commit + push por checkpoint.
