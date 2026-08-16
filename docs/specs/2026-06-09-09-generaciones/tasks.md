# Tasks · Rediseño v2 — Mis Generaciones (fase 9)

Checklist de implementación del [plan](./plan.md). Orden: **B** (estantería) → **C** (detalle).
Cada bloque cierra con build + smoke (light/dark) y su commit.

Convenciones de verificación por bloque:
- `cd frontend && pnpm exec tsc -b --force` limpio
- `pnpm build` OK
- `pnpm exec vitest run --project=storybook` sin romper stories
- Smoke en docker (`docker compose up --build -d`, `http://localhost:8000`) light + dark

---

## Bloque B — Estantería: tablón de madera + hover

### B1 · Tablón de madera (`components/library/Shelf.tsx`)
- [ ] Reemplazar la baseline `--ink` (líneas ~54-61) por un **tablón de madera**: gradiente
  `oklch(0.42 0.04 50)` → `oklch(0.32 0.035 50)`, highlight superior (`oklch(0.55 0.05 55 / .5)`) y
  sombra inferior pronunciada bajo los libros.
- [ ] Override de tono para **dark** (madera apenas más profunda/desaturada) — tokens que swapeen en
  `[data-theme="dark"]` o `oklch` fijos elegidos para ambos temas.
- [ ] Mantener `mx-12` / alineación con el riel del carousel.

### B2 · Hover "asomarse" + tooltip (`components/library/BookSpine.tsx`)
- [ ] Quitar el transform 3D (perspective + rotateX/rotateY + translate3d + scale, ~92-97) y dejar
  **`group-hover:-translate-y-3`** (≈ -14px) + sombra más marcada + brillo leve, mismo spring easing.
- [ ] Agregar **tooltip flotante** (pill `bg-ink text-paper`, absoluto sobre el lomo,
  `left-1/2 -translate-x-1/2`, `opacity-0 scale-90` → `group-hover/group-focus-visible:opacity-100
  scale-100`, `pointer-events-none`) con **título + meta** (fecha o modo).
- [ ] `prefers-reduced-motion`: conservar `motion-reduce:[transform:none]!`; el tooltip aparece en
  `group-focus-visible` (sin desplazamiento).
- [ ] Preservar View Transition (`book-jump`), ♥ favorito, título vertical Fraunces, serial, focus
  ring, `memo`.
- [ ] i18n: si el tooltip necesita label/aria nuevos, agregar claves `myGen.*` (es+en).

### Cierre B
- [ ] Build + stories OK.
- [ ] Smoke `/mis-generaciones` (estantería) light/dark: madera con sombra; hover sube el lomo
  limpio + tooltip; reduced-motion muestra tooltip en foco sin mover. Resto idéntico.
- [ ] Commit: `feat(design): estante de madera + hover del estante (fase 9)`.

---

## Bloque C — Vista Detalle (`pages/MisGeneraciones/Detail.tsx`)

> Sólo render JSX + import de `Meter`. **No** tocar la lógica de refine/marks/save/historial.

### C1 · Score: bar fijo → scorecard en el panel
- [ ] Eliminar el `<div className="fixed right-0 bottom-0 left-0 …">` (rubric flotante, ~1642-1683).
- [ ] Quitar la reserva `pb-[calc(env(safe-area-inset-bottom)+260px)] lg:pb-40` del outer div
  (~998-1004); simplificar el `storyView === "book" ? "pb-0" : …`.
- [ ] Insertar **scorecard** como primer hijo del `<aside>` de anotaciones (antes de las notas,
  ~1507): encabezado `Score final · 5 criterios` + promedio grande (`evalAvg.toFixed(1)` en
  `font-display`/accent-ink + `/10`) + **botón Guardar evaluación arriba** (reusa
  `handleSaveHumanEvaluation` + `evalSaveState`).
- [ ] Verificar scroll del aside en `edit` / `preview` / `book` (el aside tiene
  `h-[calc(100vh-288px)]` en book) y el caso `history` (el score ya no aparece ahí — confirmar OK
  en smoke).

### C2 · Rúbrica con `Meter`
- [ ] Import `Meter` de `@/components/ui/meter`.
- [ ] Reemplazar `DotsRating` (1654-1659) por `<Meter interactive value={scores[c]} max={10}
  onValueChange={(v)=>setScores(prev=>({...prev,[c]:v}))} label={t('eval.criteria.'+c)} />` + valor
  numérico al lado (mono).
- [ ] Confirmar que `DotsRating` sigue importado sólo si se usa en otro lado del archivo; si queda
  huérfano, quitar el import.

### C3 · Subrayados: note-stack → lista plana (CO-40)
- [ ] Reemplazar el bloque `note-stack`/`note-card` (1564-1636) por **lista plana** con clases
  **propias** (Tailwind), **sin** tocar reglas `note-*` de `index.css`. Cada ítem: barra accent +
  cita italic (`<q>{draftText.slice(m.start,m.end)}</q>`) + textarea de nota (`updateMarkNote`).
- [ ] Acciones por ítem (controles chicos): **regenerar fragmento** (abre `selectionBubble` modo
  refine, mismo handler), **quitar** (`removeMark`), **swatches de color** (`NOTE_COLORS` +
  `updateMarkColor`, restilados con clases propias).
- [ ] Hint "Seleccioná un pasaje para anotar" al pie.
- [ ] Quitar el toggle de pin (`marksPinned` / `note-stack--pinned`); evaluar conservar el contador
  de marcas. Si `marksPinned`/`setMarksPinned` quedan sin uso, removerlos.
- [ ] **No** tocar `MarkBubble` ni el flujo de selección/confirmación.

### C4 · Controles agrupados + meta-strip
- [ ] Agrupar la cabecera en **tabs | acciones** (layout/spacing): tabs de vista separadas del
  cluster de acciones (favorito, info, exportar, regenerar, guardar borrador). No quitar acciones.
- [ ] **Meta-strip** sobre el artículo (`modo · modelo · …` con `detail.mode_id`/`detail.model`);
  omitir campos sin data. Decidir en smoke si el popover ℹ se queda o se repliega.

### C5 · Markdown (verificación)
- [ ] Smoke: el cuerpo se lee sin `**`/`#`/`Título:` crudos (ya cubierto por `previewPlainFromDraft`).
  Limpieza ligera sólo si aparece markdown inline residual; **no** agregar renderer completo.

### Cierre C
- [ ] i18n nuevas (es+en): scorecard (`Score final · N criterios` si no existe), hint de subrayados,
  meta-strip, labels del tooltip; reusar `eval.scoreFinal`/`eval.criteria.*`/`eval.saveEval`/`myGen.*`.
- [ ] Ajustar tests de `Detail`/marks que asuman `note-stack`/`DotsRating` (query por rol/label, no
  count frágil).
- [ ] Build + stories OK.
- [ ] Smoke `/mis-generaciones/:id` light/dark: score en panel (no flota), Meter puntuable+guardable,
  subrayados lista plana con crear/editar/regenerar/recolorear/quitar OK, controles agrupados,
  lectura limpia. Probar flujo completo: seleccionar pasaje → marcar → nota → guardar evaluación en
  un cuento real con marcas.
- [ ] **Smoke obligatorio de `/evaluacion`** (light/dark): su stack de notas sigue intacto (CO-40 no
  rompió el CSS compartido).
- [ ] Commit: `feat(design): rediseño del detalle de Mis Generaciones (fase 9)`.

---

## Cierre del PR
- [ ] Marcar **CO-40 cerrado** en `docs/process/carry-over.md` (con la resolución: lista plana en el
  detalle + post-it stack intacto en `/evaluacion`).
- [ ] Verificación final completa (tsc -b --force, build, vitest storybook, smoke 3 superficies).
- [ ] PR contra `design/audit-home-requerimiento` referenciando este SDD.
