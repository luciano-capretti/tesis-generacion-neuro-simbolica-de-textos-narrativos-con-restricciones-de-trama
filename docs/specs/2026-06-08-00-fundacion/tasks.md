# Tasks: Rediseño v2 · Fase 0 — Fundación

> Derivadas de `plan.md`. Ordenadas por dependencia. Ninguna toca > ~5 archivos.
> Convención: cada tarea se valida (`Verificar`) antes de pasar a la siguiente.
> Verificación visual = Storybook lado a lado con `audit/design_handoff_tesis/prototipos/06-Componentes.html`
> en **claro y oscuro**. Build = `cd frontend && pnpm build`.

---

## Bloque A — Tokens (bloqueante; va primero y solo)

- [ ] **A1 · Reconciliar valores de token en `index.css`**
  - Acción: actualizar los OKLCH de `@theme` (light) y del bloque dark a los valores de
    `prototipos/tokens.css`, manteniendo nombres `--color-*`. `--text-xxs` 10.5→12px.
    Conservar `--accent-cool*` y `--color-acceso-*`. Agregar tokens del handoff que falten
    (sombras `--shadow-*`, motion `--ease-out`/`--dur-*`, espaciado `--s-*` si no están).
  - Acceptance: tokens light+dark con valores del handoff; `--text-xxs`=12px; paletas fijas intactas.
  - Verificar: `pnpm build`; app bootea; toggle claro/oscuro funciona; sin color roto a simple vista.
  - Files: `frontend/src/index.css`

- [ ] **A2 · Re-derivar el bridge de shadcn**
  - Acción: revisar el bloque `:root`/`@theme inline` que mapea `--background`/`--primary`/
    `--border`/`--card`/… y re-derivarlos de los nuevos `--color-*` si quedaron desfasados.
  - Acceptance: un `Dialog` y una `Table` shadcn renderizan con los colores nuevos sin drift.
  - Verificar: abrir Storybook de Dialog + Table (o una pantalla admin con tabla) en claro/oscuro.
  - Files: `frontend/src/index.css`

---

## Bloque B — Primitives (paralelizable tras A; un commit por primitive)

- [ ] **B1 · Button — verificar y preservar**
  - Acción: confirmar mapeo `default`≈primary / `accent` / `editorial-ghost`≈ghost contra el
    prototipo; verificar flecha `→` (Fraunces italic), loading (spinner+opacity), disabled,
    `:focus-visible` (ring 2px). **No agregar variantes.** Ajustes mínimos solo si algo no matchea.
  - Acceptance: las 3 variantes del prototipo se reproducen con las variantes existentes; editoriales intactas.
  - Verificar: `button.stories.tsx` con matriz variante×estado vs prototipo, claro+oscuro.
  - Files: `frontend/src/components/ui/button.tsx`, `frontend/src/components/ui/button.stories.tsx` (crear si no existe)

- [ ] **B2 · Tag/Badge — verificar tones**
  - Acción: confirmar que `Tag` cubre admin(`solid`)/ok(`success`)/warn(`warning`)/err(`danger`)/
    mode(`neutral`+borde line). Ajustar el tone "mode" si le falta borde. Sin duplicar Badge.
  - Acceptance: los 7 badges del prototipo (admin/user/200 OK/fallos/timeout/Modo/REQ) reproducibles con `Tag`.
  - Verificar: Story de `Tag` con los 7 ejemplos, claro+oscuro.
  - Files: `frontend/src/components/primitives/Tag.tsx`, `Tag.stories.tsx` (crear si no existe)

- [ ] **B3 · Chip interactivo (sobre `Toggle`)**
  - Acción: componente Chip pill (borde line, `aria-pressed`, código mono opcional, `on`→fondo ink)
    construido sobre `ui/toggle.tsx` para reusar estado/a11y. Estados default/on/disabled.
  - Acceptance: chips de AOIs del prototipo (Naturaleza on / Vínculo / Tensión / Pérdida disabled) reproducibles; togglean con teclado.
  - Verificar: Story interactiva claro+oscuro; foco visible; `aria-pressed` correcto.
  - Files: `frontend/src/components/ui/chip.tsx` (o `primitives/Chip.tsx`), Story, `components/primitives/index.ts` (export)

- [ ] **B4 · Meter (NUEVO `ui/meter.tsx`)**
  - Acción: CVA + `cn()`. Props `value`/`max`/`size`/`interactive`/`onChange`. Segmentos flex gap 2px;
    vacío=`line`, lleno=`ink`, **pico=`accent` + más alto**; "sin puntuar"=primer segmento borde punteado accent.
    Interactivo: click setea valor; teclado ←/→; `role="slider"` + `aria-valuenow/min/max`.
  - Acceptance: los 3 meters del prototipo (sin puntuar / parcial 6 / completo 10) reproducidos; versión 5-segmentos (atributos) también.
  - Verificar: Story (estático + interactivo) claro+oscuro; a11y de teclado.
  - Files: `frontend/src/components/ui/meter.tsx`, `meter.stories.tsx`

- [ ] **B5 · Alert — agregar `info` + `warning`**
  - Acción: sumar variants `info` (accent: `bg-accent-fog`, borde-izq 3px accent, ícono Fraunces italic)
    y `warning` (ocre, con override dark). Mantener default/danger/success. Layout grid `auto 1fr`.
  - Acceptance: las 3 alertas inline del prototipo (info/warn/error) reproducidas en ambos temas.
  - Verificar: `alert.stories.tsx` con las 3 variantes, claro+oscuro.
  - Files: `frontend/src/components/ui/alert.tsx`, `frontend/src/components/ui/alert.stories.tsx`

- [ ] **B6 · Campos — restyle editorial (Input/Textarea/Select)**
  - Acción: `border-line`; focus `border-ink` + ring `0 0 0 3px var(--focus)`; hover `border-ink-mute`;
    placeholder `ink-faint` italic; radius `sm`. Select con caret CSS. Textarea en `font-serif`.
    **Mantener** el fix iOS (`font-size: max(16px,1em)` en mobile). Verificar wrap con `Field`/`FormRow`.
  - Acceptance: input default/hover/focus/disabled/error/ok del prototipo reproducidos; select y textarea idem.
  - Verificar: Stories de Input/Select/Textarea claro+oscuro; smoke de **Requerimiento** (sin zoom iOS roto).
  - Files: `frontend/src/components/ui/input.tsx`, `textarea.tsx`, `select.tsx`, (+ `Field.tsx`/`FormRow.tsx` si requiere ajuste)

- [ ] **B7 · Campos — variante "línea"**
  - Acción: variante sin caja (`border-bottom` que engrosa en focus) para el form de Requerimiento.
    Implementar como variante CVA/prop reutilizable. Preservar fix iOS.
  - Acceptance: la variante "línea" existe y es usable; focus engrosa el borde inferior; a11y de focus OK.
  - Verificar: Story de la variante claro+oscuro.
  - Files: `frontend/src/components/ui/input.tsx` (o el módulo de campos), Story

---

## Bloque C — Estados (tras B; decisión simplify primero)

- [ ] **C1 · EmptyState — restyle**
  - Acción: alinear a la estética del prototipo (ícono documento punteado, título Fraunces, descripción, CTA accent con flecha).
  - Acceptance: el estado "biblioteca en blanco" del prototipo reproducido; `EmptyState.test.tsx` sigue verde.
  - Verificar: `EmptyState.stories.tsx` claro+oscuro; `pnpm test` (o el runner del repo) del test existente.
  - Files: `frontend/src/components/primitives/EmptyState/EmptyState.tsx`, `icons.tsx`, story

- [ ] **C2 · LoadingState + ErrorState**
  - Acción: pasar por `simplify` para decidir StateCard único vs siblings. Tentativa: reusar `Spinner`+`Progress`
    para LoadingState (barra indeterminada + copy de fases "Armando schema → generando texto → evaluando") y
    crear `ErrorState` (triángulo danger + título + descripción + Reintentar/Ver detalle). `prefers-reduced-motion` respetado.
  - Acceptance: los estados loading y error del prototipo reproducidos; sin animación bajo reduced-motion.
  - Verificar: Stories claro+oscuro; toggle de `prefers-reduced-motion` en DevTools.
  - Files: `frontend/src/components/primitives/{LoadingState,ErrorState}/…` (+ export en `primitives/index.ts`)

---

## Bloque D — Navbar (tras A; independiente de B/C)

- [ ] **D1 · Navbar — restyle**
  - Acción: grid `auto 1fr auto`: brand (logo + "Taller *de cuentos*" Fraunces) · tabs mono uppercase
    (activa fondo ink) · toggle tema (◐, reusar `animated-theme-toggler` si aplica, persistir `tesis:theme`) + avatar.
    Restilar sobre `layout/Navbar.tsx`/`Brand.tsx`/`UserMenu.tsx` (no recrear).
  - Acceptance: navbar del prototipo reproducido; tabs marcan `aria-current`; toggle de tema funciona y persiste.
  - Verificar: Story o smoke en una pantalla real; claro+oscuro; foco visible en tabs/toggle/avatar.
  - Files: `frontend/src/components/layout/Navbar.tsx`, `Brand.tsx`, `UserMenu.tsx` (+ `Header.tsx` si aplica)

---

## Bloque E — Cierre

- [ ] **E1 · Skeleton — verificar**
  - Acción: confirmar que `ui/skeleton.tsx` matchea el shimmer del prototipo; ajustar si difiere.
  - Acceptance: skeleton de lista del prototipo reproducido.
  - Verificar: Story claro+oscuro.
  - Files: `frontend/src/components/ui/skeleton.tsx` (+ story si hace falta)

- [ ] **E2 · Verificación integral + notas**
  - Acción: smoke de Home + Requerimiento + Evaluación en claro y oscuro; anotar micro-shifts en `notas.md`.
  - Acceptance: ninguna pantalla crashea ni tiene overflow/pantalla blanca; shifts documentados.
  - Verificar: navegación manual (Playwright) por las 3 pantallas en ambos temas; `pnpm build` limpio.
  - Files: `docs/specs/2026-06-08-00-fundacion/notas.md`

- [ ] **E3 · DESIGN.md**
  - Acción: actualizar tokens + inventario de primitives (nuevos: Meter, Chip, Error/LoadingState) + qué BEM queda pendiente de migrar por pantalla.
  - Acceptance: `DESIGN.md` refleja la fundación; consistente con el inventario real.
  - Verificar: lectura; links internos válidos.
  - Files: `frontend/DESIGN.md`

---

## Definición de "hecho" (Fase 0)

- [ ] Tokens light+dark con valores del handoff; `--text-xxs`=12; bridge shadcn consistente.
- [ ] Primitive por cada ítem de `06-componentes.md` (reuso donde existe; Meter + Error/LoadingState nuevos).
- [ ] Stories matchean el HTML de referencia en claro **y** oscuro.
- [ ] a11y: `:focus-visible`, hit ≥44px, contraste AA, `prefers-reduced-motion`.
- [ ] `cd frontend && pnpm build` limpio.
- [ ] Sin crash en Home/Requerimiento/Evaluación (micro-shifts en `notas.md`).
- [ ] `DESIGN.md` actualizado.
