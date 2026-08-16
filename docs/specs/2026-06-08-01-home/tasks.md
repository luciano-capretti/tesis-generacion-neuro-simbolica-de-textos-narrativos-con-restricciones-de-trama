# Tasks: Rediseño v2 · Fase 1 — Home + Navbar

> Derivadas de `./plan.md`. Ordenadas por dependencia. Ninguna toca > ~5 archivos.
> Verificación visual = Storybook (claro **y** oscuro) vs `audit/design_handoff_tesis/
> prototipos/01-Home.html` y `06-Componentes.html` §Navbar. Build = `cd frontend && pnpm build`.
> **Regla de oro:** la retirada de BEM (bloque D) va al final y con `grep` previo por clase.

---

## Bloque A — Specimen (Home-local; base del resto)

- [ ] **A1 · `PreviewCard`: rúbrica → `<Meter>`**
  - Acción: reemplazar `GaugeTicks` por `<Meter value max={max} size="sm" label>` en cada
    `instrument__row`. Borrar la función `GaugeTicks` local (y su bug de concatenación).
  - Acceptance: la rúbrica muestra los 5 criterios con Meters (lleno `ink`, pico `accent`),
    valores 8/10/6/8/8 reproducidos; promedio sigue calculándose.
  - Verificar: Story de `PreviewCard` claro+oscuro; el specimen ya no se ve "vacío".
  - Files: `frontend/src/components/PreviewCard.tsx`

- [ ] **A2 · `PreviewCard`: specimen/instrument → Tailwind**
  - Acción: migrar `specimen*`/`instrument*` a tokens (`bg-surface`, `border-ink`, título
    Fraunces, excerpt Source Serif + drop cap terracota, score/foot mono). Preservar las
    `specimen-note*` (notas manuscritas) con tokens. **Mantener `PreviewCardProps` igual.**
  - Acceptance: specimen idéntico al prototipo en claro/oscuro; call-site de Home sin cambios.
  - Verificar: Story claro+oscuro; drop cap y notas OK; `pnpm build`.
  - Files: `frontend/src/components/PreviewCard.tsx`, `frontend/src/components/PreviewCard.stories.tsx` (crear)

---

## Bloque B — Home content

- [ ] **B1 · `Home.tsx`: sacar docs-cta + repuntar "Ver ejemplo"**
  - Acción: eliminar el `<Link className="docs-cta">…</Link>` final. Repuntar el botón
    secundario "Ver ejemplo" de `/documentacion` al specimen (anchor `#home-specimen` +
    `id` en el `<aside>`, scroll suave con `prefers-reduced-motion`). CTA primario "Empezar" intacto.
  - Acceptance: no hay sección docs-cta; "Ver ejemplo" lleva al specimen; un solo CTA primario.
  - Verificar: smoke Home — el botón scrollea al specimen; foco gestionado; sin link roto.
  - Files: `frontend/src/pages/Home.tsx`

- [ ] **B2 · `Home.tsx`: pipeline → Tailwind**
  - Acción: migrar `pipeline*` BEM a Tailwind (números ordinales Fraunces italic, títulos,
    separador). `PipelineArrowHorizontal` se mantiene (usa `currentColor`), solo cambia el contenedor.
  - Acceptance: pipeline de 3 pasos reproducido con flechas manuscritas, claro/oscuro.
  - Verificar: smoke Home; `prefers-reduced-motion` respetado en la flecha.
  - Files: `frontend/src/pages/Home.tsx`

- [ ] **B3 · `Home.tsx`: limpiar arbitrary con escala**
  - Acción: reemplazar arbitrary que tengan equivalente de escala; **mantener** los legítimos
    (hero `text-[clamp(...)]`, `max-w-[14ch]`, `tracking-[-0.028em]`, `leading-[0.92]`).
  - Acceptance: sin arbitrary donde hay escala; hero visualmente igual.
  - Verificar: revisión del diff; `pnpm build`.
  - Files: `frontend/src/pages/Home.tsx`

- [ ] **B4 · `FlowCard`: restyle**
  - Acción: card radio del handoff — activa = borde `ink` + barra lateral `accent`
    (`border-l-4`) + "Empezar →" embebido. `aria-checked` correcto.
  - Acceptance: las 2 flow-cards (manual/guiado) reproducen el prototipo; activa marca "Empezar →".
  - Verificar: Story claro+oscuro (selec/no); foco visible.
  - Files: `frontend/src/components/FlowCard.tsx`, `FlowCard.stories.tsx` (crear si no existe)

- [ ] **B5 · `HomeStats`: tira editorial + racha condicional**
  - Acción: fusionar las 4 cards `Kpi` en una tira `divide-x divide-line` (número Fraunces
    `text-2xl` + label mono `text-xxs` uppercase, sin cajas). **Ocultar el KPI de racha si
    `current_streak === 0`.** Arbitrary→escala: `text-[10px]`/`text-[11px]`→`text-xxs`
    (piso a11y), `rounded-[10px]`→`rounded-md`, `text-[12px]`→`text-xs`. Mantener `clamp`.
  - Acceptance: tira sin cajas; racha 0 no aparece; ningún texto < 12px.
  - Verificar: Story con/sin racha, claro+oscuro; el bloque sigue oculto para user nuevo.
  - Files: `frontend/src/components/home/HomeStats.tsx`, `HomeStats.stories.tsx` (crear si no existe)

---

## Bloque C — Navbar compartido (sensible: afecta TODAS las pantallas)

- [ ] **C1 · `Header.tsx`: grid + limpiar arbitrary**
  - Acción: grid `auto 1fr auto`; migrar arbitrary del sticky/scroll (`bg-[var(--paper)]/92`,
    `shadow-[…]`, `border-[var(--ink)]`) a tokens/escala donde haya. Preservar `useIsScrolled`/`menuOpen`.
  - Acceptance: header sticky funciona (scroll cambia estado), sin arbitrary evitable.
  - Verificar: smoke scroll en Home; `pnpm build`.
  - Files: `frontend/src/components/layout/Header.tsx`

- [ ] **C2 · `Navbar.tsx` + `Brand.tsx`: tabs + brand**
  - Acción: `Navbar` tabs mono uppercase, activa = fondo `ink` + `aria-current`; migrar `app-nav`
    a Tailwind, menú mobile (stacked) preservado. `Brand` = logo SVG + "Taller *de cuentos*"
    Fraunces (em accent).
  - Acceptance: tabs y brand del prototipo reproducidos; `aria-current` en la activa; mobile OK.
  - Verificar: Story `Navbar` (claro/oscuro, tab activa, menú mobile).
  - Files: `frontend/src/components/layout/Navbar.tsx`, `Brand.tsx`, `Navbar.stories.tsx` (crear)

- [ ] **C3 · `UserMenu.tsx` + `ThemeToggle`: avatar + toggle**
  - Acción: restilar avatar + menú; reusar `ThemeToggle`. Verificar que matchee el look ◐ del
    prototipo; ajustar solo estilo (no lógica ni persistencia `tesis:theme`).
  - Acceptance: avatar/menú del prototipo; toggle alterna y persiste el tema.
  - Verificar: smoke toggle (persiste tras reload); claro/oscuro.
  - Files: `frontend/src/components/layout/UserMenu.tsx`, `frontend/src/components/ThemeToggle.tsx` (solo si el look difiere)

- [ ] **C4 · Smoke cross-page del navbar**
  - Acción: revisar que el restyle del navbar no rompió otras pantallas.
  - Acceptance: `/`, `/requerimiento` y `/admin` renderizan sin overflow/quiebre, claro/oscuro.
  - Verificar: navegación manual (Playwright) por esas pantallas en ambos temas.
  - Files: — (verificación)

---

## Bloque D — Limpieza (al final, con grep previo)

- [ ] **D1 · i18n: quitar keys `home.docsCta.*`**
  - Acción: borrar `home.docsCta.*` de `es.json` y `en.json`. No tocar otras keys.
  - Acceptance: sin keys huérfanas de docsCta; el resto intacto.
  - Verificar: `grep` de `docsCta` en `src/` = 0; `pnpm build`.
  - Files: `frontend/src/locales/es.json`, `frontend/src/locales/en.json`

- [ ] **D2 · Retirar BEM exclusivo de `index.css`**
  - Acción: borrar `app-nav*`, `app-top*`, `gauge*`, `instrument*`, `specimen*` (+`specimen--stamp`),
    `pipeline*`, `docs-cta*`. **Antes de cada borrado, `grep` de la clase en todo `src/`**; si
    aparece fuera de lo migrado, NO borrar y documentar en `notas.md`.
  - Acceptance: los bloques borrados no tienen referencias; `index.css` más chico.
  - Verificar: `grep` por clase = 0 referencias; `pnpm build`; smoke Home (nada perdió estilo).
  - Files: `frontend/src/index.css`

---

## Bloque E — Decoraciones + cierre

- [ ] **E1 · Decoraciones: token/clip**
  - Acción: `HomeFillers`/`DeskLamp` — ajustar token/clipping si el rediseño lo pide (clip tras
    el navbar). Sin rediseño. `prefers-reduced-motion` respetado.
  - Acceptance: decoraciones se ven bien en claro/oscuro, sin corte feo tras el navbar.
  - Verificar: smoke Home; toggle reduced-motion.
  - Files: `frontend/src/components/home/HomeFillers.tsx`, `DeskLamp.tsx`

- [ ] **E2 · Verificación integral + `notas.md`**
  - Acción: paridad vs `01-Home.html` claro/oscuro; anotar micro-shifts del navbar en otras
    pantallas y cualquier BEM no retirado.
  - Acceptance: Home con paridad razonable; sin crash; shifts documentados.
  - Verificar: `pnpm build` limpio + story tests verdes + smoke Home/Requerimiento/Admin.
  - Files: `docs/specs/2026-06-08-01-home/notas.md`

---

## Definición de "hecho" (Fase 1)

- [ ] Home (`/`) con estética del handoff en claro **y** oscuro; specimen usa `<Meter>`.
- [ ] Stats = tira `divide-x`; racha solo si > 0; nada < 12px.
- [ ] Navbar compartido restilado (grid, tabs `aria-current`, toggle reusado) sin romper otras pantallas.
- [ ] docs-cta removido (componente + BEM + i18n); tab/ruta `/documentacion` intactos.
- [ ] BEM exclusivo (`app-nav/app-top/specimen*/instrument*/gauge*/pipeline*/docs-cta*`) retirado, con grep que confirma 0 referencias.
- [ ] Decoraciones preservadas; a11y (radiogroup, aria-current, focus-visible, reduced-motion).
- [ ] `cd frontend && pnpm build` limpio; smoke Home + 1–2 pantallas OK.
