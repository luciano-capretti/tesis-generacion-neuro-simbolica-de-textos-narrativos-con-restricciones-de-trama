# Plan: Primitivo `<Eyebrow>`

Plan técnico de [`spec.md`](./spec.md). Primero el primitivo (con story+test), después las migraciones en 2 tandas (tokens estándar / page-specific), con checkpoint de `tsc` entre cada commit.

## Paso 1 — Crear `<Eyebrow>` (commit IMPLEMENT 1)

1. `components/primitives/Eyebrow.tsx`: cva `eyebrowVariants("font-mono uppercase", { size: {sm:"text-[10px]", md:"text-[10.5px]"}, tracking: {tight:"tracking-[0.18em]", wide:"tracking-[0.22em]"} })`, default `md`/`wide`. Renderiza `<p>`; prop `rule?: boolean|string` (default `h-px w-8 bg-accent`); aplica `inline-flex items-center gap-3` cuando hay `rule`; el `<span aria-hidden className="block flex-shrink-0 {rule}">` va primero. `cn` de `@/lib/cn`, `ref` como prop, export `eyebrowVariants` con `eslint-disable react-refresh/only-export-components`.
2. `components/primitives/index.ts`: `+ export * from "./Eyebrow"`.
3. `Eyebrow.stories.tsx` (con/sin rule, sm/md, tight/wide) + `Eyebrow.test.tsx` (rule presente/ausente, size/tracking, override className).
4. **Checkpoint**: `npx tsc --noEmit` + `pnpm vitest run` (Eyebrow).

## Paso 2 — Migrar kickers de tokens estándar (commit IMPLEMENT 2)

Mecánico: reemplazar el `<p>`+`<span>` por `<Eyebrow>`, preservando color/display/margin por className. Leer el bloque exacto de cada sitio al migrar.

| Sitio | `<Eyebrow>` resultante |
|---|---|
| `pages/Home.tsx:86` | `<Eyebrow rule className="mb-6 flex text-ink-mute">` (rule=true → w-8 bg-accent; `flex` pisa `inline-flex`) |
| `components/home/HomeStats.tsx:32` | `<Eyebrow rule="h-px w-7 bg-accent" className="mb-4 flex text-ink-3">` |
| `pages/Documentacion/index.tsx:96` | `<Eyebrow rule="h-px w-7 bg-accent" className="mb-4 flex text-ink-3">` |
| `pages/Documentacion/parts/SectionHead.tsx:28` | `<Eyebrow tracking="tight" className="mb-2 text-ink-3">` (sin rule) |
| `pages/Documentacion/parts/RubricSection.tsx:37` | `<Eyebrow size="sm" tracking="tight" className="m-0 mb-1 text-accent-ink">` |
| `pages/Documentacion/parts/GlossarySection.tsx:28` | `<Eyebrow size="sm" tracking="tight" className="m-0 mb-1 text-accent-ink">` |
| `pages/Documentacion/parts/ModesSection.tsx:46` | `<Eyebrow tracking="tight" className="m-0 mb-1 text-ink-3">` |

**Checkpoint**: `npx tsc --noEmit`.

## Paso 3 — Migrar kickers page-specific (commit IMPLEMENT 3)

Colores propios de cada superficie → van por className (no hay token genérico que aplique).

| Sitio | `<Eyebrow>` resultante |
|---|---|
| `pages/EvaluatorApp.tsx:261` | `<Eyebrow rule="h-px w-6 bg-[oklch(1_0_0_/_0.6)]" className="text-[oklch(0.98_0.015_85/0.82)]">` (inline-flex default = original) |
| `pages/Acceso.tsx:53` | `<Eyebrow rule="h-px w-6 bg-white/60" className="relative z-[1] mb-4 text-acceso-paper/80">` |

**Checkpoint**: `npx tsc --noEmit` + grep: cero `<span aria-hidden className="…h-px…">` (hairline hand-rolled) en los 9 consumidores.

## Verificación final (T-cierre, antes de `gh pr ready`)

```bash
cd frontend && npx tsc --noEmit && pnpm vitest run && pnpm build
docker compose up --build   # smoke visual
```

Smoke por pantalla (debe verse **idéntico**): Home (hero kicker), `/` HomeStats, `/documentacion` (hero + cada section head + cards rubric/glossary/modes), evaluador-público landing, `/acceso` (aside del specimen).

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| `flex` vs `inline-flex` (Home/HomeStats usan `flex`) | El componente default `inline-flex` cuando hay rule; los sitios `flex` lo pisan por className (tailwind-merge: display, gana el último). Verificar en smoke. |
| Color exacto (ink-mute vs ink-3 vs accent-ink vs page-specific) | Color SIEMPRE por className (no se colapsa a un tone). Copiar el token original tal cual. |
| Rule `block flex-shrink-0` vs original `inline-block` (Acceso) | Dentro de un flex el display del hijo no cambia el layout de una barra fija `h-px w-6`; `flex-shrink-0` solo evita encoger (no aplica acá). Visual idéntico; verificar en smoke. |
| `SectionHead.tsx` es compartido | Migrar SectionHead cubre todas las secciones que lo usan de un solo cambio. Confirmar al leer que es el único kicker del componente. |
| EvaluatorApp es evaluador-público | Cambio acotado a 1 kicker; sin tocar lógica. Aprobado (Q3). |

## Secuencia de commits (FASE IMPLEMENT)

Tras el commit #1 del SDD (spec+plan+tasks) + push + PR draft contra `docs/fe-component-audit`:
1. `feat(fe): primitivo Eyebrow (kicker mono + hairline)`
2. `refactor(fe): migrar kickers de tokens estándar a Eyebrow`
3. `refactor(fe): migrar kickers page-specific (evaluador/acceso) a Eyebrow`

`gh pr ready` al cerrar todo.
