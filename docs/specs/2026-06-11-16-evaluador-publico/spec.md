# Spec: Rediseño v2 · Evaluador público (flujo completo)

## Objetivo

Llevar el flujo del **evaluador público** (`/`, `EvaluatorApp.tsx`) al rediseño v2 definido en el handoff
`audit/design_handoff_tesis/prototipos/16-EvaluadorPublico.html`, **fiel al prototipo** y funcionando
igual de bien en **desktop y mobile**. Es un re-skin + re-layout: la lógica del flujo
(`useEvaluatorFlow.ts`) y los contratos con el backend **no cambian**.

El evaluador es un humano invitado que: (0) revisa una consigna —trama + personajes— y dispara la
generación; (1) espera mientras se generan dos cuentos; (2) lee los dos cuentos y los puntúa en 5
criterios (cada uno, para cada cuento, 1–10); (3) responde una encuesta opcional de 3 preguntas;
(4) recibe un agradecimiento con su meta de sesión; (5) se despide. El **video de onboarding**
(`OnboardingFlow`, iframe desktop+mobile) y el `HelpFab` se conservan intactos.

### User stories / criterios de aceptación

- Como evaluador, veo en todo momento un **topbar** con la marca + la etiqueta del paso actual y un
  **"thread"** (barra de progreso accent) que avanza con el flujo.
- Como evaluador en la **Consigna**, leo la trama y los personajes con el look v2 (papel reglado, fichas
  con monograma), puedo **editar la trama y la descripción**, y cambiar el **género** de cada personaje
  con un toggle, antes de generar.
- Como evaluador, mientras se generan los cuentos veo una **pantalla dedicada** con dos lomos de libro
  que se llenan, un checklist de fases y una barra con %.
- Como evaluador, en **Leer + evaluar** puedo desplegar un recordatorio de la consigna, alternar entre
  cuento A/B en mobile (en desktop se ven lado a lado), marcar "Lo leí", y puntuar cada criterio con un
  **gauge de 10 segmentos**. Una **sendbar sticky** con un anillo me muestra cuántas puntuaciones faltan
  y habilita "Enviar evaluación" sólo cuando están las 10.
- Como evaluador, la **encuesta**, el **agradecimiento** (con track de meta de 3) y la **despedida**
  tienen el look v2 del prototipo.
- El rediseño **no rompe** ninguna funcionalidad actual: generación, envío de scores (con su confirm
  dialog), encuesta opcional, contador de sesión persistido, modo dev (`VITE_EVALUATOR_DEV`:
  `DevPairTypeBar` + `PresetPager` + `DevDebugPanel`), telemetría de tiempos, manejo de 409.

### Fuera de alcance (este PR)

- La pantalla **autenticada** de Evaluación (que comparte `RubricaForm`/`DotsRating`): **no se toca**.
- La lógica de `useEvaluatorFlow.ts`, tipos (`types/evaluator.ts`), mutations/queries, backend.
- El contenido del video de onboarding.

## Stack

- React 19 + Vite + TypeScript (strict), Tailwind v4 CSS-first (tokens en `frontend/src/index.css`, tema
  vía `data-theme` en `<html>`; sin `tailwind.config.js`, sin variante `dark:`).
- shadcn `new-york`; primitives propios (`Button`, `Input`, `Textarea`, `Eyebrow`, `ToggleGroup`).
- react-i18next (es+en, paridad obligatoria); TanStack Query; Storybook + Vitest (project `storybook`).
- Estado del flujo: `useEvaluatorFlow` (useReducer + useState), **sin cambios**.

## Comandos

```bash
# Typecheck estricto (el Docker usa tsc -b; validar así, no solo --noEmit)
cd frontend && pnpm exec tsc -b --force

# Stories de los componentes nuevos
cd frontend && pnpm exec vitest run --project=storybook

# Levantar (build + serve) para verificación en vivo
docker compose up --build -d   # luego poll http://localhost:8000/api/health → 200
```

## Estructura del proyecto

```
frontend/src/
  pages/EvaluatorApp.tsx              Shell: orquesta fases + chrome v2 (se re-skinnea)
  components/evaluator/
    BrandHeader.tsx                   → evoluciona a topbar v2 (marca + where + thread)
    AsideBookStack.tsx                Reuso en el hero de la Consigna
    constants.ts / helpers.ts         SESSION_GOAL, IS_DEV, toRoman, etc. (reuso)
    EvaluatorGenerating.tsx           NUEVO: pantalla de generación (lomos + fases)
    EvaluatorRubric.tsx + ScoreGauge  NUEVO: rúbrica gauge 10-seg (solo público)
    SendBar.tsx                       NUEVO: barra sticky con anillo SVG
    *.stories.tsx                     Stories de los nuevos
    index.ts                          Barrel: exporta los nuevos
  components/GenderToggle.tsx         Reuso (toggle de género)
  components/OnboardingFlow.tsx       Intacto (video)
  hooks/useEvaluatorFlow.ts           Intacto (lógica)
  hooks/useSimulatedProgress.ts       Driver del % de la pantalla Generando
  locales/{es,en}.json               Claves evaluator.* (reuso + nuevas)
docs/specs/2026-06-11-16-evaluador-publico/  spec.md · plan.md · tasks.md
audit/design_handoff_tesis/prototipos/16-EvaluadorPublico.html  Handoff (se versiona)
```

## Estilo de código

- Nunca `<button>` nativo → primitive `Button` (variantes cva). Todo texto user-facing con `t()` en
  es+en. Preferir clases de escala Tailwind sobre px arbitrario (piso a11y `text-xxs`=12px para texto
  legible). `type="button"` explícito al usar `Button` fuera de un form.
- Comentarios sólo cuando el *porqué* no es obvio.

```tsx
// Etiqueta del paso + porcentaje del thread derivados del phase (sin estado nuevo).
const STEP_META: Record<Phase, { whereKey: string; index: number }> = {
  idle: { whereKey: "evaluator.steps.consigna", index: 0 },
  generating: { whereKey: "evaluator.steps.generando", index: 1 },
  evaluating: { whereKey: "evaluator.steps.leer", index: 2 },
  submitting: { whereKey: "evaluator.steps.leer", index: 2 },
  survey: { whereKey: "evaluator.steps.encuesta", index: 3 },
  submitted: { whereKey: "evaluator.steps.gracias", index: 4 },
};
```

## Estrategia de testing

- **Storybook + Vitest** (`--project=storybook`): una story por componente nuevo (`EvaluatorGenerating`,
  `ScoreGauge`/`EvaluatorRubric`, `SendBar`, topbar). Componentes con props requeridas → patrón
  `args` a nivel meta + `render`.
- **Typecheck**: `pnpm exec tsc -b --force` exit 0.
- **i18n**: paridad es↔en (flatten-diff) = 0 mismatches.
- **Smoke manual (Playwright)**: recorrer las 6 pantallas en desktop y mobile (ver Criterios de éxito).
- No se agregan tests unitarios de lógica (la lógica no cambia; `useEvaluatorFlow.test.tsx` sigue verde).

## Límites

- **Siempre**: seguir el prototipo al pie de la letra (layout, jerarquía, tokens); primitive `Button`;
  `t()` en es+en con paridad; verificar con `tsc -b` + build en docker; conservar el onboarding (video)
  y todo el comportamiento del modo dev; mantener accesibilidad (roles/aria del prototipo: `radiogroup`,
  `aria-pressed`, foco visible).
- **Preguntar primero**: cualquier cambio que toque `useEvaluatorFlow.ts`, `RubricaForm`/Evaluación,
  tipos o backend; quitar funcionalidad existente; bumpear `FLOW_VERSION` del onboarding.
- **Nunca**: `<button>` nativo; hardcodear texto user-facing fuera de `*.stories.tsx`; tocar la pantalla
  autenticada de Evaluación; romper el flujo de envío/confirm/encuesta; commitear `assets/screenshots/`.

## Criterios de éxito

1. El evaluador público se ve **fiel al prototipo** en desktop y mobile en las 6 pantallas, con el
   topbar + thread persistente.
2. Consigna: trama y descripción **editables** (reskineadas), toggle de género funcional; "Generar"
   dispara la generación.
3. Generando: pantalla dedicada con lomos + checklist de fases + barra/% manejada por
   `useSimulatedProgress`; respeta `prefers-reduced-motion`.
4. Leer+evaluar: refcon plegable, tabs A/B en mobile + lado a lado en desktop, "Lo leí" por cuento,
   **gauge de 10** por criterio/lado, sendbar sticky con anillo que refleja `missing` y habilita el
   envío sólo con las 10 puntuaciones; confirm dialog existente intacto.
5. Encuesta / Gracias / Despedida con el look v2; contador de sesión y CTAs funcionan.
6. Modo dev intacto (`DevPairTypeBar`, `PresetPager`, `DevDebugPanel`).
7. `tsc -b` limpio, stories verdes, paridad i18n 0/0, health 200 tras `docker compose up --build`.

## Preguntas abiertas

- Ninguna pendiente. Decisiones cerradas con el usuario: (a) Consigna **mantiene edición** reskineada;
  (b) el gauge nuevo se aplica **solo al evaluador público** (Evaluación autenticada intacta).
