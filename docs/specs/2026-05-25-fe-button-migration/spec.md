# SPECIFY — `refactor/fe-button-migration` (PR #6 del audit FE)

> Rama hija de la umbrella `docs/fe-component-audit`. Cierra **CO-25** (migrar los
> `<button>` nativos restantes al primitive `Button`). El piloto público
> (`EvaluatorApp`/`HelpFab`) ya se migró en #78.

## Decisión del usuario (criterio + scope)

- **Criterio**: migrar **sólo los botones de acción genuinos (Cat A)** al primitive
  `Button` + variante; los **controles especializados (Cat B)** se quedan (no son
  botones del DS).
- **Scope**: **una sola PR** (todos los Cat A).
- Convergencia visual aceptada (el look pasa a las variantes del DS), como en
  form-skins. Skills del repo siempre: `vercel-react-best-practices`, a11y,
  tokens, sin nativos nuevos ([[feedback_no_native_button]]).

## Primitive `Button` (variantes disponibles)

`variant`: default/destructive/outline/secondary/ghost/link + editoriales
(letterpress/accent/editorial-ghost/pager/fab). `size`: default/sm/lg/icon.
`size="icon"` es **cuadrado** (`rounded-md`); los toggles redondos se migran con
`Button ... className="rounded-full h-N w-N"` (override puntual; A1 —una variante
`shape="round"` formal— queda como nicety aparte, no bloquea).

## MIGRAR — Cat A (acción genuina)

| # | Ubicación | Hoy | → variante |
|---|---|---|---|
| 1 | `GenerationProgress.tsx:131` | retry, `underline` | `variant="link"` |
| 2 | `AppTop.tsx:130` | toggle menú mobile (`.app-top__menu-btn`, aria-expanded/controls) | `variant="ghost" size="icon"` (conservar aria-*) |
| 3-4 | `PresetSwitcher.tsx:59,82` | ‹ › prev/next (`h-9 rounded border`) | `variant="outline" size="icon"` (conservar aria-controls/disabled) |
| 5-6 | `CharactersStep.tsx:55` + `Evaluadores/index.tsx:526` | `.pc-add` "agregar personaje" | `variant="outline"` |
| 7 | `Requerimiento/index.tsx:648` | "siguiente experimento" `underline` (dev) | `variant="link"` |
| 8-9 | `BookToolbar.tsx:40,43` | ‹ › page nav (`BTN` const) | `variant="ghost" size="icon"` |
| 10 | `MisGeneraciones/index.tsx:366` | limpiar búsqueda | `variant="ghost"` o `link` |
| 11-12 | `MisGeneraciones/index.tsx:404,419` | paginación prev/next (pills) | `variant="outline"` |
| 13 | `MyGenerationsToolbar.tsx:94` | filtro favoritos (pill, `aria-pressed`) | `Button` + `className` pill + `aria-pressed` |
| 14 | `MyGenerationListItem.tsx:62` | favorito ♥ (`h-6 w-6 rounded-full`, `aria-pressed`) | `size="icon" variant="ghost"` + `className="rounded-full"` |
| 15 | `MisGeneraciones/Detail.tsx:1129` | favorito (`aria-pressed`) | idem #14 |
| 16 | `MisGeneraciones/Detail.tsx:1273` | "localizar" `underline` | `variant="link"` |
| 17 | `Evaluacion.tsx:722` + `Detail.tsx:1564` | pin notas (`h-7 w-7 rounded-full`, `aria-pressed`) | `size="icon" variant="ghost"` + `className="rounded-full"` |

→ **~17 botones / ~9 archivos.** Todos conservan `aria-pressed`/`aria-label`/
`aria-expanded`/`disabled` actuales.

## DEJAR — Cat B (especializados / integrales a un widget bespoke)

- **CharacterBlock** (`:53` ticks AttrBar, `:110` `.pc-star`, `:132` `.pc-del`) —
  "player card" bespoke (consistente con #4 que la mantuvo bespoke).
- **DotsRating** (`:37`) — selector de rating.
- **MonthPicker** (`:77,119,128,142`) — widget date-picker (trigger + year nav + grid).
- **Post-it / note-card** (`Evaluacion.tsx:763` regen, `:774` swatch, `:786` remove;
  `Detail.tsx:1635` swatch, `:1647` remove) — diseño post-it cohesivo bespoke.
- **AOI cards** (`AoisStep.tsx:35`, `Evaluadores/index.tsx:587`) — `aria-pressed` selectable.
- **FlowCard** (`:29`) — `role="radio"`.
- **HistoryTimeline** (`:68`) — selector `aria-pressed` tipo tab.
- **RevisionDiff** (`:217`) — bandas de minimap (`aria-hidden`/`tabIndex`).
- **admin/StoryDetail** (`:270`) — `role="tab"`.
- **SortableHead** (`:28`) — header `aria-sort`.
- **PasswordInput toggle** (`primitives/Field/controls.tsx:52`) — interno del input.

## Borderline (a confirmar en review — propongo DEJAR)

- `MisGeneraciones/Detail.tsx:1341,1355` — accept/reject del **menú flotante de
  refine** (oklch oscuro hardcodeado). Son acciones, pero el menú es bespoke; migrar
  cambiaría su look. **Propongo dejar** (o migrar si lo querés convergido).
- `MisGeneraciones/Detail.tsx:1608` — abre el selection-bubble (lee rect). Integrado
  al UX de marcado. **Propongo dejar.**

## Fuera de alcance

- Cat B (no se tocan).
- `ui/sidebar.tsx`, `ui/animated-theme-toggler.tsx` (internos shadcn; CO-13 excluyó el toggler).
- A1 formal (`Button shape="round"`): se resuelve por `className` puntual; la variante queda como nicety futura.

## Criterios de aceptación

1. Los ~17 Cat A usan `Button` (con su variante); 0 `<button>` nativo nuevo.
2. a11y idéntica: `aria-pressed`/`aria-label`/`aria-expanded`/`aria-controls`/
   `disabled`/`type` preservados; los toggles siguen anunciando estado.
3. Cat B intactos (sin tocar).
4. Visual: convergencia razonable a las variantes del DS, "lindo" (los redondos
   siguen redondos vía `className`).
5. CSS muerta tras migrar (`.pc-add`, `.app-top__menu-btn`, `BTN` de BookToolbar,
   etc.): borrar si queda sin consumidores (auditar).
6. `tsc` + `vitest` + `pnpm build` + `prettier` OK.
7. Smoke por superficie (Home/FlowCard intacto, Requerimiento, MisGen list+detail,
   Evaluacion, Evaluadores, book viewer, preset switcher, paginación).

## Verificación

```bash
cd frontend && npx tsc --noEmit && npx vitest run && pnpm build
```
+ grep de regresión: 0 `<button` nativo nuevo en los archivos migrados; Cat B sin cambios.
