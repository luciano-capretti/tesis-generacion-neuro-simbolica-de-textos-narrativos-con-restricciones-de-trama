# Spec · Rediseño v2 — Regenerar fragmento (pantalla 10)

**Rama:** `feat/rediseno-v2/09-generaciones` (mismo PR #138 que fase 9)
**Handoff:** `audit/design_handoff_tesis/pantallas/10-regenerar.md` · `prototipos/10-Regenerar.html`
**Contexto:** dentro del detalle de Mis Generaciones (`/mis-generaciones/:id`).
**Fecha SPECIFY:** 2026-06-09

---

## 1. Contexto y problema

"Regenerar fragmento" no es una pantalla aparte: es el flujo donde el usuario **subraya un
tramo del cuento y le pide al modelo que lo reescriba**. Hoy ese flujo usa:

- un **Card flotante** (`MarkBubble`, `placement="sidebar"`) que se superpone arriba del panel al
  seleccionar texto, con dos modos (agregar nota / refinar con IA);
- la propuesta del modelo se muestra **inline en la columna de lectura** (`refineState.mode==="preview"`).

El prototipo `10-regenerar` pide un flujo distinto, en **dos pasos**:

1. **El pedido** vive en el **panel derecho** (donde las notas), con **pestañas**; la selección
   queda **marcada en su lugar** (sin popover flotando sobre el texto).
2. **El diff en bloques** (rojo "se elimina" / verde "texto nuevo") con un **toolbar flotante**
   anclado al borde del bloque nuevo (Reintentar / Descartar / Aceptar).

Esto reconfigura el panel que acabo de armar en la fase 9 (scorecard + notas + subrayados) y
**reemplaza el `MarkBubble` flotante** por el panel con pestañas.

## 2. Objetivo

Llevar el flujo de regenerar fragmento al diseño del prototipo 10 — pedido en el panel con
pestañas (marca in situ, sin popover) + diff en bloques con acciones ancladas — **preservando la
lógica de refine/marks/save** existente (mismas mutations y máquina de estados; cambia la UI).

## 3. Alcance

### Paso 1 — Pedido en el panel (sin popover flotante)
- Al **seleccionar** texto en el visor, el tramo queda **marcado in situ** con el estilo `.picked`
  del prototipo (`bg accent-fog` + subrayado `accent` vía `inset box-shadow`). **Se elimina el
  `MarkBubble` flotante.**
- El **panel derecho** pasa a tener **pestañas** debajo del scorecard:
  **Regenerar · Notas · Subrayados**.
  - **Regenerar** (activa al haber selección): eyebrow "Fragmento elegido" + cita del tramo (italic,
    borde `accent`, fondo `accent-fog`) + label "¿Cómo querés mejorarlo? · opcional" + **textarea** +
    botones **"Generar propuesta"** (accent) y **"Quitar selección"** (ghost) + hint mono
    "⌘⏎ generar · Esc cancelar".
  - **Notas**: la textarea de notas generales (lo que hoy está en el panel).
  - **Subrayados**: la lista plana de subrayados (fase 9).
- Sin selección, la pestaña Regenerar muestra un hint ("Seleccioná un pasaje para regenerarlo").
- **Sin chips de sugerencia** ("Más conciso / Más poético / …") — descartados explícitamente por el
  usuario en el handoff.

### Paso 2 — Diff en bloques
- La propuesta del modelo se muestra como **diff en bloques** (reemplaza el preview inline actual):
  - header "Propuesta del modelo" + meta "1 tramo · N palabras Δ";
  - párrafos de contexto normales (sin markdown crudo);
  - bloque **"— Se elimina"** (tint rojo: `oklch(0.96 0.025 25)` claro / `oklch(0.28 0.05 25)` dark,
    borde, label mono, texto tachado en `ink-mute`);
  - bloque **"+ Texto nuevo"** (tint verde: `oklch(0.95 0.05 150)` claro / `oklch(0.3 0.06 150)`
    dark, borde, label mono, `<mark>` resaltando lo que cambió);
  - **toolbar flotante** anclado al borde superior derecho del bloque nuevo
    (`surface-raised`, borde, sombra, pill): **↻ Reintentar · ✕ Descartar · ✓ Aceptar cambio**
    (último en accent). **No** una barra al pie.
  - foot: resumen "sale N palabras · entra N palabras · el resto no cambia".
- **Aceptar** aplica el cambio (misma lógica que hoy) · **Descartar** vuelve al texto · **Reintentar**
  pide otra propuesta.

## 4. Fuera de alcance (no-goals)

- **Refactor de la máquina de estados de refine** (refineState/save/marks): se reutiliza tal cual;
  sólo cambia la UI que la dispara y la que muestra el resultado.
- Cambios de backend / del endpoint de refine.
- El toggle de vista del diff **"Bloques / Lado a lado / Solo nuevo"**: se implementa **sólo
  "Bloques"** (modo preferido por el usuario). Los otros dos modos se difieren (decisión §5.3).
- Tocar `/evaluacion` (comparte `MarkBubble`; ver §6 riesgos).

## 5. Decisiones a confirmar en este STOP

1. **Selección → ¿nota o regenerar?** Hoy al seleccionar, el `MarkBubble` ofrece *agregar nota* **o**
   *refinar*. El prototipo 10 abre la pestaña **Regenerar**. **Propuesta:** al seleccionar, marcar in
   situ y abrir **Regenerar**; en esa pestaña, además de "Generar propuesta" / "Quitar selección",
   un botón secundario **"Guardar como subrayado"** cubre el caso de sólo anotar (lo manda a la
   lista de Subrayados con su nota). Así todo vive en el panel, sin popover. *(Alternativa: mantener
   un mini-affordance in situ para "anotar vs regenerar".)*
2. **Scorecard + pestañas.** El panel queda: **scorecard arriba (fijo)** + pestañas
   Regenerar/Notas/Subrayados debajo. *(Alternativa: meter el score como cuarta pestaña — no
   recomendado, el score es la acción principal de la pantalla.)*
3. **Diff: sólo "Bloques".** Implementar el diff en bloques sin el toggle de 3 modos (Lado a lado /
   Solo nuevo se difieren). ¿OK?
4. **`MarkBubble`.** Se deja de usar en MisGeneraciones (reemplazado por el panel). El componente
   **no se borra** (lo usa `/evaluacion`); sólo se desconecta de este detalle.

## 6. Criterios de aceptación

- [ ] Seleccionar texto **no** abre ningún popover flotante; el tramo queda **marcado in situ**
  (`accent-fog` + subrayado accent) y el panel cambia a la pestaña **Regenerar**.
- [ ] El panel tiene **pestañas Regenerar · Notas · Subrayados** bajo el scorecard; cada una muestra
  su contenido; sin selección, Regenerar muestra el hint.
- [ ] La pestaña Regenerar tiene cita + textarea + "Generar propuesta" (accent) + "Quitar selección"
  + hint de teclado; **sin chips**.
- [ ] La propuesta se muestra como **diff en bloques** (— se elimina rojo / + texto nuevo verde),
  sin markdown crudo, con el **toolbar flotante** (Reintentar / Descartar / Aceptar) anclado al
  bloque nuevo, y el resumen al pie.
- [ ] Aceptar/Descartar/Reintentar funcionan igual que hoy (sin regresión del refine).
- [ ] Atajos: ⌘⏎ genera, Esc cancela/quita selección.
- [ ] Todo con `t()` (es+en) · clases de escala Tailwind (sin px) · light + dark.
- [ ] `tsc -b --force` limpio · `pnpm build` OK · stories OK · smoke en docker (selección →
  pedido → diff → aceptar) y **smoke de `/evaluacion`** (su `MarkBubble` sigue intacto).

## 7. Riesgos

- **Máquina de refine delicada**: `refineState`, `selectionBubble`, `applyRefinePreview`,
  `submitRefineFromBubble`, `executeRegenerate` están acoplados. Reusar la lógica y sólo cambiar UI
  exige cuidado para no romper el accept/discard/retry ni el remapeo de marcas.
- **`MarkBubble` compartido con `/evaluacion`**: desconectarlo acá no debe afectar Evaluación.
  Smoke obligatorio de ambas.
- **Marca in situ vs marcas guardadas**: la selección provisional (`.picked`) convive con los
  subrayados ya guardados (que se renderizan con `renderStoryWithMarks`). Definir bien la
  precedencia visual para que no se pisen.
