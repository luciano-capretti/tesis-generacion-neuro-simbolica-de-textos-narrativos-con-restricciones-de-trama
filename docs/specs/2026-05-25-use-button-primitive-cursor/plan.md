# Plan: Botones del evaluador público al primitive `Button`

Plan técnico para la [spec](./spec.md). Orden por dependencia: primero el primitive (las variantes que todo lo demás consume), después los consumers, después el onboarding (independiente), y verificación al final.

## Componentes y dependencias

```
button.tsx (variantes cva)  ←── EvaluatorApp.tsx (10 botones)
                            ←── HelpFab.tsx (1 botón)

onboarding/*.html (CSS)     ──  independiente (no toca React)
```

`EvaluatorApp.tsx` y `HelpFab.tsx` dependen de las variantes nuevas → **el primitive se hace primero**. El onboarding es CSS puro, sin dependencias → puede ir en cualquier orden.

## Diseño de variantes en `button.tsx`

La base cva ya aporta `cursor-pointer`, `disabled:pointer-events-none disabled:opacity-50`, focus ring y layout `inline-flex items-center justify-center gap-2`. Se **agregan** estas variantes a `buttonVariants.variants.variant` (no se toca ninguna existente):

1. **`letterpress`** — CTA terracota con anillos inset (el look del CTA "Generar" y del "Enviar" de la rúbrica):
   `bg-accent text-[var(--paper)] font-mono uppercase tracking-[0.26em] rounded-[3px] shadow-[inset_0_0_0_1px_oklch(1_0_0/0.34),inset_0_0_0_4px_var(--accent),inset_0_0_0_5px_oklch(1_0_0/0.55),0_10px_24px_oklch(0_0_0/0.18)] hover:bg-[color-mix(in_oklch,var(--accent)_92%,black_8%)]`
   - Es el look canónico (Landing CTA). El `SubmitBar` usa el mismo look con matices (tracking `0.2em`, padding `px-7 py-3`, drop-shadow `0_6px_16px`, `disabled:opacity-40`) → se resuelven con `className` puntual sobre la variante (tw-merge gana el override de `shadow`/`tracking`/`padding`). El defining look (anillos inset + accent) vive en la variante.

2. **`accent`** — accent sólido **sin** anillos (el "otra vez" del ThankYou y el "Enviar" del diálogo de confirmación):
   `bg-accent text-[var(--paper)] font-mono uppercase tracking-[0.26em] rounded-[3px] hover:bg-[color-mix(in_oklch,var(--accent)_92%,black_8%)]`
   - El "Enviar" del diálogo difiere en `rounded-sm`, `tracking-[0.18em]`, `text-bg`, `disabled:opacity-40` → `className` puntual.

3. **`editorial-ghost`** — borde `line`, fondo transparente, mono uppercase, hover sunk (el "terminar" del ThankYou, el "otra vez" del Farewell, el "cancelar" del diálogo):
   `border border-line bg-transparent text-ink-mute font-mono uppercase tracking-[0.22em] rounded-[3px] hover:bg-bg-sunk hover:text-ink`
   - Matices de tracking/padding/`text-ink` (cancelar) → `className` puntual.

4. **`pager`** — flechas ‹/› del `PresetPager`:
   `bg-transparent px-2 font-display text-[22px] leading-none text-accent italic transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-30`
   - Nota: `disabled:opacity-30` propio (la base usa `opacity-50`) → la variante lo pisa.

5. **`fab`** — FAB redondo del `HelpFab`:
   `rounded-full bg-accent text-[var(--paper)] font-semibold shadow-lg hover:opacity-90`
   - El posicionamiento (`fixed right-4 bottom-4 z-40 h-11 w-11 ...`) es layout → queda como `className` en el uso.

6. **"Leer/Ocultar"** del `StoryCard` (mono uppercase underline, `text-ink-mute`): no amerita variante propia. Se usa `variant="link"` (ya existe) + `className` con `font-mono text-[10.5px] uppercase tracking-[0.18em] text-ink-mute`. Es un único uso.

### Notas de implementación que afectan el render

- **Children intactos**: el CTA y el "otra vez" llevan un `<span>` de texto + un `<span>` flecha con `group-hover:translate-x-0.5`. `Button` renderiza `children`, así que esos `<span>` se pasan tal cual. **El `group` debe ir en el `Button`** (vía `className="group"`) porque la base cva no lo trae, sino la flecha no anima.
- **Overrides de gap/width**: base usa `gap-2`; el CTA usa `gap-3` y `w-full` → `className`. tw-merge resuelve el conflicto de `gap-*` y deja el del uso.
- **`size`**: para botones con padding propio (casi todos los editoriales), usar `size="default"` y pisar el padding por `className`, o no pasar `size` y dejar que `defaultVariants.size="default"` aplique `h-9 px-4 py-2` y luego pisar. Verificar que el padding final sea EXACTO al actual (`py-3.5`, `py-3`, etc.). Si `h-9` molesta, agregar `h-auto` en el `className`.
- **`asChild`**: no se necesita (todos son `<button>` reales con `onClick`, no links).

## Onboarding (CSS, independiente)

En `frontend/public/onboarding/bienvenida.html` y `bienvenida-mobile.html`: agregar `cursor: pointer;` a la regla `.letterpress { … }`. Es el único selector de botón sin cursor (`.controls button` y `.btn-secondary` ya lo tienen, y `#skipBtn` hereda de `.controls button`). Cambio de una línea por archivo.

## Orden de implementación

1. **Primitive** — agregar las 5 variantes (`letterpress`, `accent`, `editorial-ghost`, `pager`, `fab`) a `button.tsx`. Verificar type-check.
2. **EvaluatorApp.tsx** — reemplazar los 10 `<button>` por `<Button variant=…>`, preservando handlers/aria/disabled/children. Importar `Button` desde `@/components/ui/button`.
3. **HelpFab.tsx** — reemplazar el `<button>` por `<Button variant="fab" size="icon" className="fixed …">`.
4. **Onboarding** — `cursor: pointer` en `.letterpress` (ambos HTML).
5. **Verificación** — type-check + lint + format + smoke visual.

Pasos 2–4 son independientes entre sí una vez hecho el paso 1; podrían paralelizarse, pero al ser pocos archivos se hacen secuencialmente para revisar el visual de cada uno.

## Riesgos y mitigación

- **Regresión visual** (el objetivo es visual idéntico). *Mitigación:* comparar clase por clase contra el original (ya inventariado en spec); smoke visual con Playwright MCP sobre cada estado (idle, generating, evaluating, submitted, farewell, diálogo, FAB, onboarding desktop+mobile).
- **`tailwind-merge` resolviendo mal un override** (ej. `shadow-[...]` de variante vs `className`). *Mitigación:* donde el override sea total (SubmitBar shadow), poner el shadow completo en el `className` del uso; donde sea el look compartido, en la variante. Verificar en browser que la sombra renderiza.
- **`group-hover` de la flecha** deja de animar si falta `group`. *Mitigación:* incluir `group` en el `className` de los botones con flecha; chequear el hover en smoke.
- **`disabled:opacity` distinto** (pager 0.30, submit 0.40 vs base 0.50). *Mitigación:* la variante `pager` define su opacity; los casos 0.40 se pisan por `className` en el uso.
- **Padding/altura del `size` default** alterando el alto del botón. *Mitigación:* usar `h-auto` + padding explícito por `className` cuando el original no tenía `h-9`.

## Checkpoints de verificación

- **Tras paso 1**: `cd frontend && npx tsc --noEmit` limpio; las variantes existen en el tipo `VariantProps`.
- **Tras paso 2 y 3**: type-check limpio; no quedan `<button` nativos en `EvaluatorApp.tsx` ni `HelpFab.tsx` (grep); `pnpm lint` limpio; prettier aplicado.
- **Tras paso 4**: grep confirma `cursor: pointer` dentro del bloque `.letterpress` en ambos HTML.
- **Final**: smoke visual Playwright MCP — recorrido completo del evaluador público, `cursor: pointer` en hover de todos los botones, estados intactos, 0 errores de consola. Anotar carry-over del resto de la UI en `docs/process/carry-over.md`.

## Fuera de alcance (carry-over → PR de "toda la UI")

`Evaluacion.tsx`, `Requerimiento/*`, `CharacterBlock.tsx`, `FlowCard.tsx`, `GenerationProgress.tsx`, admin, misGeneraciones, `DotsRating` y cualquier otro `<button>` nativo del repo.
