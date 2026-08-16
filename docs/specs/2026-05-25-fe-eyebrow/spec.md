# Spec: Primitivo `<Eyebrow>` (kicker mono + hairline)

> Rama hija de la umbrella `docs/fe-component-audit` (#80). Cierra el hallazgo **A1** del audit: el patrón "eyebrow" (kicker/overline mono uppercase, a veces con una línea hairline) repetido sin componente. Ver [`docs/audits/2026-05-25-fe-component-audit.md`](../../audits/2026-05-25-fe-component-audit.md).

## Objetivo

Crear `components/primitives/Eyebrow.tsx` y migrar los usos reales del patrón, eliminando la duplicación del bloque `font-mono uppercase tracking-[…] text-[…]` + el `<span aria-hidden className="h-px w-N bg-…" />` de la línea.

**Corrección de scope respecto al audit**: el audit estimó "~35 usos", pero ese conteo (`tracking-[0.2`) sobre-cuenta. El relevo preciso da **~11 eyebrows reales**; el resto son falsos positivos (variantes de `Button`, un badge posicionado en Acceso, labels inline). De los 11, **9 son kickers `<p>`** que migran limpio; **2 son `<span>` inline** de `RubricaForm` (fragmentos de un header, no kickers de sección) → se dejan afuera.

**Criterio de aceptación informal**: existe `<Eyebrow>`; los 9 kickers `<p>` lo usan; visual **idéntico** al actual ([[feedback-refactor-preserve-visual]]); cero `<span aria-hidden className="h-px …">` hand-rolled en esos consumidores.

## Supuestos

1. **Eyebrow es nuevo** (no existe). Vive en `components/primitives/Eyebrow.tsx` (archivo único, patrón `Tag`/`Spinner`), exportado del barrel `components/primitives/index.ts`.
2. **Todos los que migran son `<p>`** → el componente renderiza `<p>` (sin polimorfismo). Los 2 `<span>` de `RubricaForm:58,65` quedan afuera (son fragmentos inline de un flex header, no kickers).
3. **Matriz de variación real** (relevada):

   | Eje | Valores observados |
   |---|---|
   | size | `text-[10px]`, `text-[10.5px]` |
   | tracking | `tracking-[0.18em]`, `tracking-[0.22em]` |
   | hairline (izq.) | none; o `h-px w-{6,7,8} bg-{accent, white/60, oklch(...)}` |
   | color texto | `text-ink-mute`, `text-ink-3`, `text-accent-ink`, + page-specific `text-acceso-paper/80`, `text-[oklch(...)]` |
   | display | `flex` (Home) vs `inline-flex` (Acceso/EvaluatorApp) |
   | margin | `mb-6/mb-4/mb-2/mb-1` (layout per-site) |

4. **`size` y `tracking` se modelan como variantes cva** (los 2 ejes tipográficos claros y acotados). **El color y la display y el margin van por `className`** (varían por superficie, incluyendo 2 page-specific que ningún enum cubriría) → así se preserva el color exacto de cada sitio. No se inventa un `tone` enum ahora (ver Q1).
5. **La hairline va por prop `rule`** (no className suelto), para DRY-ear el `<span aria-hidden>` y su `aria-hidden`. `rule` acepta `boolean | string`: `true` = default `h-px w-8 bg-accent`; string = clases propias (ancho/color) para los sitios que difieren.

## Stack

- React 19 + Vite + TS, Tailwind v4 (tokens DS), `class-variance-authority`, `cn` de `@/lib/cn`.
- Patrón de primitivo: `components/primitives/Tag.tsx` / `Spinner.tsx` (cva + `cn` + `ref` como prop + export del `*Variants` con `eslint-disable react-refresh/only-export-components`).

## Comandos

```bash
cd frontend && npx tsc --noEmit
cd frontend && pnpm vitest run
cd frontend && pnpm build
docker compose up --build   # smoke visual de las pantallas migradas
```

## Estructura

```
frontend/src/
  components/primitives/
    Eyebrow.tsx          → NUEVO (cva size/tracking + prop rule)
    Eyebrow.stories.tsx  → NUEVO
    Eyebrow.test.tsx     → NUEVO
    index.ts             → + export * from "./Eyebrow"
  # migraciones (9 kickers <p>):
  pages/Home.tsx:86
  components/home/HomeStats.tsx:32
  pages/Documentacion/index.tsx:96
  pages/Documentacion/parts/SectionHead.tsx:28        (cubre Glossary/Modes/Rubric/Aois)
  pages/Documentacion/parts/RubricSection.tsx:37
  pages/Documentacion/parts/GlossarySection.tsx:28
  pages/Documentacion/parts/ModesSection.tsx:46
  pages/EvaluatorApp.tsx:261                            (evaluador-público — ver Q3)
  pages/Acceso.tsx:53
docs/specs/2026-05-25-fe-eyebrow/{spec,plan,tasks}.md
```

## Estilo de código (diseño propuesto del componente)

```tsx
const eyebrowVariants = cva("font-mono uppercase", {
  variants: {
    size: { sm: "text-[10px]", md: "text-[10.5px]" },
    tracking: { tight: "tracking-[0.18em]", wide: "tracking-[0.22em]" },
  },
  defaultVariants: { size: "md", tracking: "wide" },
});

const DEFAULT_RULE = "h-px w-8 bg-accent";

export interface EyebrowProps
  extends HTMLAttributes<HTMLParagraphElement>, VariantProps<typeof eyebrowVariants> {
  /** Hairline a la izquierda. `true` = default (h-px w-8 bg-accent); string = clases propias (ancho/color). */
  rule?: boolean | string;
  ref?: Ref<HTMLParagraphElement>;
}

export function Eyebrow({ className, size, tracking, rule, children, ref, ...props }: EyebrowProps) {
  const ruleCls = rule === true ? DEFAULT_RULE : rule;
  return (
    <p
      ref={ref}
      className={cn(eyebrowVariants({ size, tracking }), rule && "inline-flex items-center gap-3", className)}
      {...props}
    >
      {ruleCls ? <span aria-hidden className={cn("block flex-shrink-0", ruleCls)} /> : null}
      {children}
    </p>
  );
}
```

Ejemplos de migración (preservando color/display/margin por className):
- Home: `<Eyebrow rule className="mb-6 flex text-ink-mute">…</Eyebrow>` (`flex` pisa `inline-flex`).
- HomeStats: `<Eyebrow rule="h-px w-7 bg-accent" className="text-ink-3 mb-4">…`
- Acceso: `<Eyebrow rule="h-px w-6 bg-white/60" className="relative z-[1] mb-4 text-acceso-paper/80">…`
- SectionHead: `<Eyebrow tracking="tight" className="text-ink-3 mb-2">…` (sin rule)
- RubricSection/Glossary: `<Eyebrow size="sm" tracking="tight" className="text-accent-ink m-0 mb-1">…`

## Testing

- `Eyebrow.stories.tsx`: con/ sin rule, sm/md, tight/wide.
- `Eyebrow.test.tsx`: render con rule (existe el `<span aria-hidden>`), sin rule (no existe), aplica size/tracking, override de className.
- Regresión: `pnpm vitest run` verde; `npx tsc --noEmit`; `pnpm build`.
- Visual: smoke de cada pantalla migrada — **idéntico** al actual.

## Límites

- **Siempre**: visual idéntico; tokens del DS; `tsc`+`vitest`+`build` limpios; conventional commit sin `Co-Authored-By` ([[feedback-commits]]); author `lucho.capretti@gmail.com`; SDD commit (spec+plan+tasks) primero → push → PR draft contra la umbrella → recién IMPLEMENT ([[feedback-sdd-commit-strategy]]).
- **Preguntar primero**: agregar un `tone` enum (Q1); incluir/excluir el eyebrow de EvaluatorApp (Q3).
- **Nunca**: rediseñar; tocar otros hallazgos del audit acá ([[feedback-separate-responsibilities]]); migrar los `<span>` de RubricaForm (no son eyebrows); usar `<button>`/colores hardcodeados.

## Criterios de éxito

1. Existe `<Eyebrow>` (cva `size`/`tracking` + prop `rule`), exportado del barrel, con story + test.
2. Los **9 kickers `<p>`** usan `<Eyebrow>`; visual idéntico (smoke).
3. Cero `<span aria-hidden className="h-px …">` hand-rolled en esos 9 consumidores.
4. `npx tsc --noEmit` + `pnpm vitest run` + `pnpm build` verdes.
5. Los 2 `<span>` de RubricaForm quedan explícitamente afuera (documentado en notas).
6. spec/plan/tasks commiteados y PR (draft → ready) contra la umbrella.

## Preguntas abiertas

Todas resueltas con el usuario (2026-05-25):

- **Q1 (resuelta).** Color por **`className`** (sin `tone` enum). Preserva exacto cada color, incluidos los 2 page-specific.
- **Q2 (resuelta).** Los 2 `<span>` de `RubricaForm:58,65` quedan **afuera** (no son kickers; migrarlos pediría `asChild` por poco valor).
- **Q3 (resuelta).** El eyebrow de `EvaluatorApp.tsx:261` **se incluye** (1 kicker, bajo riesgo).
