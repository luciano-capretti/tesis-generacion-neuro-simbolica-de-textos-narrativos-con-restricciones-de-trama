# Plan: Rediseño v2 · Fase 0 — Fundación

> Plan técnico para `spec.md` (mismo directorio). Aprobado naming de tokens:
> **mantener `--color-*`, adoptar solo los valores del handoff.**

## Inventario real (lo que YA existe → reuso) vs lo que falta

Auditoría del codebase antes de planificar (clave para el mandato de reuso):

| Ítem del handoff (`06-componentes.md`) | Estado en el build | Acción |
|---|---|---|
| **Tokens** (color/tipo/espaciado/radios) | `index.css` `@theme` + `:root`/dark, nombres `--color-*` | **Reconciliar valores** |
| **Button** primary/accent/ghost + size + flecha + pill | `ui/button.tsx` (CVA) con `default`/`accent`/`letterpress`/`editorial-ghost`/`pager`/`fab`/… | **Preservar** + verificar mapeo. **Sin variante nueva** |
| **Campos** input/select/textarea + variante "línea" | `ui/input.tsx`, `ui/textarea.tsx`, `ui/select.tsx` (shadcn default, aún no editorial) + `primitives/Field`, `primitives/FormRow` | **Restilar** a editorial + **agregar variante "línea"** |
| **Chip** (AOIs, interactivo `aria-pressed`) | `primitives/Tag` (estático `<span>`, tones+pill) · `ui/toggle.tsx` (interactivo) | **Chip interactivo** sobre `Toggle` (reuso); `Tag` queda para estáticos |
| **Badge** (rol/status) | `primitives/Tag` ("reemplaza al Badge shadcn") | **Reuso `Tag`** + verificar tones (admin/ok/warn/err/mode) |
| **Meter / gauge** (rúbrica 10, atributos 5, pico=accent) | **NO existe primitive** — solo BEM `.gauge` (index.css:801) | **CREAR `ui/meter.tsx`** |
| **Alert inline** info/warn/error | `ui/alert.tsx` (variants default/danger/success) | **Agregar `info` + `warning`** |
| **Estado vacío** | `primitives/EmptyState` (con icons, test, story) | **Restilar** (ya existe) |
| **Estado loading** | `primitives/Spinner` + `ui/progress.tsx` | **Componer** (Spinner + Progress + copy de fases) — evaluar `LoadingState` |
| **Estado error** | — | **CREAR `ErrorState`** (sibling de EmptyState) o variante de un `StateCard` común |
| **Navbar** | `layout/Navbar.tsx` + `Header`/`Brand`/`UserMenu` (BEM `.app-nav`/`.app-top`) | **Restilar** componente existente |
| **Skeleton** | `ui/skeleton.tsx` | **Verificar** (shimmer) — probablemente OK |

**Conclusión:** la Fase 0 es ~80% reconciliación/restyle y ~20% creación. Único primitive
nuevo seguro: **Meter**. Posible nuevo: **ErrorState** (o `StateCard` que unifique vacío/loading/error).

## Componentes y orden de implementación

Dependencia raíz: **los tokens primero** (todo lo demás los consume). Después, los
primitives son mayormente independientes entre sí (archivos distintos) → se pueden
hacer en cualquier orden, pero los agrupo por riesgo creciente.

```
1. TOKENS (index.css)                         ← bloqueante, va primero y solo
        │
        ├─ 2. Button   (verificar/preservar)  ← bajo riesgo, casi no cambia
        ├─ 3. Tag/Badge + Chip interactivo
        ├─ 4. Meter (NUEVO)
        ├─ 5. Alert (+ info/warning)
        ├─ 6. Campos (Input/Textarea/Select + variante "línea")  ← toca muchas pantallas
        ├─ 7. Estados (EmptyState restyle + Loading + Error)
        └─ 8. Navbar (restyle layout/Navbar + toggle de tema)
        │
9. STORIES de verificación (por componente, claro+oscuro vs 06-Componentes.html)
10. DESIGN.md + notas.md (micro-shifts documentados)
```

### Paso 1 — Tokens (`frontend/src/index.css`)
- Actualizar los valores OKLCH de `@theme` (light) y del bloque dark a los de
  `prototipos/tokens.css`, **manteniendo los nombres `--color-*`**.
- `--text-xxs`: 10.5px → **12px** (fix INFORME §1.3).
- Conservar `--accent-cool*` y las paletas fijas `--color-acceso-*` (el handoff no
  las cubre; son intencionales).
- Re-derivar el **bridge de shadcn** (`--background`, `--primary`, `--border`, …) si
  sus valores quedaron desfasados de los nuevos `--color-*`, para que Table/Dialog/etc.
  no driftee.
- Confirmar mecanismo de theming intacto: `data-theme="dark"` + `localStorage['tesis:theme']`.
- **Checkpoint:** `pnpm build`; app bootea; toggle claro/oscuro OK; no hay color roto.

### Paso 2 — Button (`ui/button.tsx`)
- **Preservar** las variantes editoriales (mandato explícito del usuario). Verificar
  que `default`≈primary, `accent`, y `editorial-ghost`≈ghost matcheen el prototipo.
- Confirmar flecha `→` (Fraunces italic) y estados loading/disabled/focus-visible.
- **No se agrega variante nueva** (el handoff no trae ninguna que no tengamos).
- Story con la matriz variante×estado del prototipo.

### Paso 3 — Tag/Badge + Chip
- `Tag`: verificar que los tones cubren admin(`solid`)/ok(`success`)/warn(`warning`)/
  err(`danger`)/mode(`neutral`). Ajustar si falta el look "mode" (borde line).
- **Chip interactivo:** componente que envuelve `Toggle` con estética pill (borde line,
  `aria-pressed`, código mono opcional). Reusa `Toggle`; no duplica estado.

### Paso 4 — Meter (`ui/meter.tsx`, NUEVO)
- CVA + `cn()`. Props: `value`, `max` (10 rúbrica / 5 atributos), `size`, `interactive`,
  `onChange`. Segmentos flex gap 2px; vacío=`line`, lleno=`ink`, **pico=`accent` + más alto**.
- Estado "sin puntuar": primer segmento con borde punteado accent (invitación).
- Interactivo: click setea valor hasta ese segmento; teclado (←/→) + `role="slider"` a11y.
- Reemplaza conceptualmente el BEM `.gauge` (la migración real de `.gauge` ocurre en
  los PRs de pantalla; acá solo se crea el primitive + Story).

### Paso 5 — Alert (`ui/alert.tsx`)
- Agregar variants **`info`** (accent: `bg-accent-fog`, borde-izq accent) y **`warning`**
  (ocre, con override dark). Mantener default/danger/success.
- Borde-izquierdo 3px del color semántico (grid `auto 1fr` ícono+texto).

### Paso 6 — Campos (`ui/input.tsx`, `ui/textarea.tsx`, `ui/select.tsx`)
- Restilar a editorial: `border-line`, focus `border-ink` + ring `0 0 0 3px var(--focus)`,
  hover `border-ink-mute`, placeholder `ink-faint` italic, radius `sm`.
- **Variante "línea"** (sin caja, `border-bottom` que engrosa en focus) — usada por
  Requerimiento. Implementar como variante CVA o prop.
- Select con caret CSS. Textarea en `font-serif` para texto largo.
- Verificar que `primitives/Field`/`FormRow` (label + estado + mensaje error mono)
  envuelven bien estos campos. **Mantener el fix iOS** (`font-size: max(16px,1em)` en mobile).
- **Riesgo alto** (toca muchas pantallas) → checkpoint de smoke acá.

### Paso 7 — Estados
- `EmptyState`: restilar a la estética del prototipo (ícono punteado, título Fraunces,
  CTA accent). Ya tiene icons/test/story.
- **Loading**: componer `Spinner` + `Progress` (indeterminado, barra deslizante, sin
  falsa precisión) + copy de fases ("Armando schema → generando texto → evaluando").
- **Error**: nuevo `ErrorState` (triángulo danger + título + descripción + Reintentar/Ver detalle).
- Evaluar unificar los tres en un `StateCard` común si reduce duplicación (decisión en TASKS).
- Todos respetan `prefers-reduced-motion`.

### Paso 8 — Navbar (`layout/Navbar.tsx` + `Brand`/`UserMenu`)
- Restilar grid `auto 1fr auto`: brand (logo + "Taller *de cuentos*" Fraunces) · tabs
  mono uppercase (activa fondo ink) · toggle tema (◐) + avatar.
- Reusar `animated-theme-toggler.tsx` si aplica; persistir en `tesis:theme`.
- Tentativo: dejar el primitive listo acá; cada pantalla lo integra en su PR.

### Paso 9 — Stories de verificación
- Una Story por primitive cubriendo default/hover/focus/loading/disabled/error según
  corresponda, comparada lado a lado con `06-Componentes.html` en **claro y oscuro**.

### Paso 10 — Documentación
- `DESIGN.md`: actualizar tokens + inventario de primitives + qué quedó BEM pendiente.
- `notas.md`: registrar micro-shifts visuales en pantallas actuales (esperados; se
  resuelven cuando cada pantalla se rehace en su PR).

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Restilar primitives compartidos (Button/Input/Alert/Tag/Navbar) altera **todas** las pantallas actuales antes de migrarlas | Es esperado: la fundación apunta al look final y cada pantalla se rehace inmediatamente después en su PR. Cambios token-driven, sin romper estructura. Documentar shifts en `notas.md`. Smoke de 3 pantallas para descartar quiebres reales (pantalla blanca/overflow) |
| Cambiar valores de token (accent 38→42, xxs 10.5→12) desplaza color/tamaño en toda la app | Esperado y deseado (es el rediseño). Verificar contraste AA en ambos temas |
| Bridge shadcn (`--primary`/`--background`) desfasado de los nuevos `--color-*` → Table/Dialog driftean | Re-derivar el bridge en el Paso 1 y smoke de un Dialog + una Table |
| Variante "línea" de campos rompe el fix de zoom iOS | Mantener `font-size: max(16px,1em)` en mobile en ambas variantes |
| Crear de más (StateCard genérico vs 3 componentes) | Decidir en TASKS con `simplify`; preferir reuso de EmptyState/Spinner/Progress existentes |

## Qué es paralelizable vs secuencial

- **Secuencial:** Paso 1 (tokens) antes que todo. Paso 10 (docs) al final.
- **Paralelo:** Pasos 2–8 son archivos independientes; se pueden encarar en cualquier
  orden una vez que los tokens están. Las Stories (9) se hacen junto a cada componente.

## Checkpoints de verificación

1. Tras Paso 1: `pnpm build` + boot + toggle de tema OK.
2. Tras cada primitive: Story matchea el HTML de referencia en claro **y** oscuro.
3. Tras Paso 6 (campos): smoke de Requerimiento (la pantalla que más campos usa).
4. Final: `cd frontend && pnpm build` limpio; smoke Home + Requerimiento + Evaluación
   en claro y oscuro (sin crash); micro-shifts anotados en `notas.md`.

## Fuera de alcance (recordatorio)

- Migrar el BEM de cualquier pantalla (eso es cada PR de pantalla).
- Vaciar `index.css` de selectores globales (se vacía progresivamente).
- Cambios de backend (no se prevén).
- `localStorage['tdc-theme']` (se mantiene `tesis:theme`).
