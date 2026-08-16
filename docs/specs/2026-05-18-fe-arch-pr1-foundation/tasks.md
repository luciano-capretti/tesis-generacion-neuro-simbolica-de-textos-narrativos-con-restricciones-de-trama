# TASKS: PR 1 — Foundation del refactor FE

**Spec:** [`spec.md`](./spec.md)
**Plan:** [`plan.md`](./plan.md)
**Rama:** `refactor/fe-arch-pr1-foundation` (sale de `refactor/fe-architecture`)
**Estado:** **TASKS** — pendiente OK humano antes de IMPLEMENT.

## Reglas no negociables (input explícito del humano)

1. **Una task = un commit** (cuando es código). Verificaciones tienen su task propia sin commit.
2. **Acceptance siempre testeable** con comando concreto o smoke visual reproducible.
3. **Quality gate por task de código**: `pnpm build` + `pnpm typecheck` verdes antes del commit. En tasks que tocan runtime (hooks, constantes), también smoke manual.
4. **Sin `Co-Authored-By`**, conventional commits, author `Luciano Capretti <lucho.capretti@gmail.com>`.
5. **Si una task escala** a >5 archivos o >1h, partirla.
6. **Si algo bloquea** (peer dep conflict, schema raro, etc.) → parar y consultar.

## Convenciones de notación

- `[ ]` = task pendiente · `[x]` = task hecha · `[~]` = en progreso · `[!]` = bloqueada
- **Acceptance**: comando o verificación concreta para marcar la task como done.
- **Commit**: mensaje exacto a usar (Conventional Commits).
- **Riesgo**: lo flaggeo si el plan ya identificó uno relevante.

## Pre-requisitos antes de empezar IMPLEMENT

- [ ] Estoy en rama `refactor/fe-architecture` (la rama del PR 1 se crea en Task 0.1)
- [ ] Docker compose levantado (`docker compose up --build` corriendo)
- [ ] `pnpm@10.29.2` instalado (`corepack prepare pnpm@10.29.2 --activate`)
- [ ] MCP Playwright conectado (`claude mcp list` muestra `✓ Connected`)
- [ ] Working dir limpio (sin cambios sin commitear)

---

## Bloque 0 — Setup de la rama del PR

### Task 0.1 — Crear rama `refactor/fe-arch-pr1-foundation`
- **Acceptance:**
  - `git checkout refactor/fe-architecture && git pull origin refactor/fe-architecture` OK (estoy al día).
  - `git checkout -b refactor/fe-arch-pr1-foundation` OK.
  - `git branch --show-current` → `refactor/fe-arch-pr1-foundation`.
- **Commit:** sin commit propio (es solo branch creation).

---

## Bloque 1 — Migración a pnpm canónico

### Task 1.1 — Auditar `Dockerfile` actual
- **Acceptance:**
  - Leer `Dockerfile` completo y entender:
    - Qué stage es el frontend builder
    - Qué `COPY` hace y desde dónde
    - Si hay variables de build (VITE_*)
  - Anotar en notas internas (no commitear) la estructura exacta para adaptar Task 1.2.

### Task 1.2 — Migrar Dockerfile npm → pnpm + eliminar `package-lock.json`
- **Archivos:** `Dockerfile`, eliminar `frontend/package-lock.json`.
- **Acceptance:**
  - En el stage frontend builder del Dockerfile: reemplazar `RUN npm ci` y `RUN npm run build` por:
    ```dockerfile
    RUN corepack enable && corepack prepare pnpm@10.29.2 --activate
    RUN pnpm install --frozen-lockfile
    RUN pnpm build
    ```
    (Ajustando los `COPY` necesarios según contexto del Task 1.1.)
  - Eliminar `frontend/package-lock.json` con `git rm frontend/package-lock.json`.
- **Verificar:** Task 1.3.
- **Commit:** `chore(fe): migrar npm → pnpm como package manager canónico`
  - Body:
    ```
    - Dockerfile: corepack enable + pnpm@10.29.2 + pnpm install --frozen-lockfile
    - Eliminar package-lock.json (queda solo pnpm-lock.yaml)

    Cierra estado mixto npm/pnpm. pnpm es lo que se usaba local;
    ahora el build de docker tambien lo usa para que cualquier
    pnpm add se vea en prod sin sync manual.
    ```

### Task 1.3 — Verificar docker build con pnpm
- **Acceptance:**
  - `docker compose build` exit 0.
  - `docker compose up` levanta limpio (sin errores en logs del frontend).
  - Smoke manual: `curl -s http://localhost | head` devuelve HTML válido.
  - Smoke MCP: navegar `/` con `mcp__playwright__browser_navigate` y snapshot OK.
- **No commit** (es solo verificación de Task 1.2).

---

## Bloque 2 — Instalar deps base del refactor

### Task 2.1 — Instalar TanStack Query
- **Acceptance:**
  - `cd frontend && pnpm add @tanstack/react-query @tanstack/react-query-devtools`
  - `frontend/package.json` muestra ambas en `dependencies`.
  - `pnpm-lock.yaml` actualizado.

### Task 2.2 — Instalar dev tools (prettier, jsx-a11y, codegen, msw, testing-library, visualizer)
- **Acceptance:**
  - ```bash
    cd frontend && pnpm add -D \
      prettier prettier-plugin-tailwindcss \
      eslint-plugin-jsx-a11y \
      openapi-typescript \
      msw \
      @testing-library/react @testing-library/user-event @testing-library/jest-dom \
      rollup-plugin-visualizer
    ```
  - Todas en `devDependencies` del `package.json`.
  - Sin warnings críticos de peer dependency (warnings de version mismatch tolerables; **errors → parar y consultar**).

### Task 2.3 — Verificar build con deps nuevas
- **Acceptance:**
  - `cd frontend && pnpm build` exit 0.
  - `cd frontend && pnpm install --frozen-lockfile` exit 0 (lockfile commiteable).
- **Commit (agrupa 2.1+2.2+2.3):** `feat(fe): instalar deps base del refactor (TQ, prettier, jsx-a11y, tests, codegen, visualizer)`
  - Body:
    ```
    Dependencies:
    - @tanstack/react-query + devtools (server state, PR 2+)
    - prettier + prettier-plugin-tailwindcss (format + class sorting, PR 1)
    - eslint-plugin-jsx-a11y (a11y en lint, PR 1 warn / PR 4 error)
    - openapi-typescript (codegen tipos backend, PR 1+)
    - msw (mock service worker para tests, PR 2+)
    - @testing-library/{react,user-event,jest-dom} (unit/integration, PR 2+)
    - rollup-plugin-visualizer (bundle analysis, monitor por PR)

    Sin uso en este PR mas alla del install + verificacion. Los usos
    reales empiezan en PR 2.
    ```

---

## Bloque 3 — Eliminar deps huérfanas

### Task 3.1 — Confirmar cero usos en `frontend/src`
- **Acceptance:**
  - `grep -rE "@iconify/react|@tanstack/react-router|@types/react-router-dom" frontend/src/` → 0 matches.
  - (Si hay matches, parar y consultar — no se eliminan.)

### Task 3.2 — Eliminar deps
- **Acceptance:**
  - `cd frontend && pnpm remove @iconify/react @tanstack/react-router @types/react-router-dom`
  - `package.json` no las contiene.
  - `pnpm-lock.yaml` actualizado.

### Task 3.3 — Verificar build + typecheck + smoke
- **Acceptance:**
  - `cd frontend && pnpm build` exit 0.
  - `cd frontend && pnpm typecheck` exit 0.
  - Smoke manual de cada ruta con MCP Playwright (snapshot rápido cada una):
    - `/`, `/login`, `/dashboard`, `/requerimiento`, `/mis-generaciones`, `/evaluacion`, `/evaluadores`, `/admin`, `/documentacion`.
  - Sin regresión visual.
- **Commit (agrupa 3.1+3.2+3.3):** `chore(fe): eliminar deps huérfanas (@iconify/react, @tanstack/react-router, @types/react-router-dom)`
  - Body:
    ```
    - @iconify/react: 0 usos en frontend/src/, lucide-react es el unico icon set.
    - @tanstack/react-router: 0 usos, usamos react-router-dom v7.
    - @types/react-router-dom: v5 instalado pero usamos react-router-dom v7
      (que trae sus propios tipos). Mismatch resuelto.
    ```

---

## Bloque 4 — Configurar Prettier

### Task 4.1 — Crear `.prettierrc.json`
- **Archivos:** `frontend/.prettierrc.json` (nuevo).
- **Acceptance:**
  - Contenido:
    ```json
    {
      "semi": true,
      "singleQuote": false,
      "tabWidth": 2,
      "printWidth": 100,
      "trailingComma": "all",
      "arrowParens": "always",
      "plugins": ["prettier-plugin-tailwindcss"],
      "tailwindStylesheet": "./src/index.css"
    }
    ```

### Task 4.2 — Crear `.prettierignore`
- **Archivos:** `frontend/.prettierignore` (nuevo).
- **Acceptance:**
  - Contenido:
    ```
    dist/
    node_modules/
    coverage/
    storybook-static/
    src/types/api.gen.ts
    pnpm-lock.yaml
    package-lock.json
    ```

### Task 4.3 — Agregar scripts a `package.json`
- **Archivos:** `frontend/package.json`.
- **Acceptance:**
  - Sección `scripts` incluye:
    ```json
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "typecheck": "tsc -b --noEmit",
    "codegen": "node scripts/codegen-openapi.mjs",
    "test": "vitest",
    "test:e2e": "playwright test"
    ```

### Task 4.4 — Verificar config sin aplicar
- **Acceptance:**
  - `cd frontend && pnpm format:check` exit 1 (esperado, muestra muchos archivos que necesitan format).
  - `cd frontend && pnpm typecheck` exit 0 (script nuevo funciona).
- **Commit (agrupa 4.1-4.4):** `chore(fe): config Prettier + plugin Tailwind class sorting`
  - Body:
    ```
    - .prettierrc.json con singleQuote false, semi true, printWidth 100,
      plugin Tailwind para auto-ordenar clases.
    - .prettierignore ignora generated files, lockfiles, node_modules, dist.
    - Scripts en package.json: format, format:check, typecheck, codegen,
      test, test:e2e.

    El reformat real del codebase va en el commit siguiente (aislado para
    blame limpio).
    ```

---

## Bloque 5 — Aplicar Prettier al codebase (commit aislado)

### Task 5.1 — Aplicar format al codebase entero
- **Acceptance:**
  - `cd frontend && pnpm format` exit 0.
  - `cd frontend && pnpm format:check` exit 0 (clean).
  - `cd frontend && pnpm build` exit 0 (Prettier no cambia semántica).
  - `cd frontend && pnpm typecheck` exit 0.
  - Smoke manual con MCP: snapshot de `/` y `/dashboard`, comparar con previos → idéntico visualmente.
- **Commit:** `style(fe): aplicar Prettier al codebase (auto-format)`
  - Body:
    ```
    Commit aislado de Prettier. Sin cambios funcionales: solo whitespace,
    comillas, trailing commas y orden de clases Tailwind.

    Para reviewers de futuros blames: usar `git blame --ignore-revs-file`
    con este commit, o saltarlo en blame.
    ```
- **Riesgo (del plan):** Tamaño grande (+1000/-1000 LOC probable). Mitigación: verificar smoke visual + build.

---

## Bloque 6 — Habilitar eslint-plugin-jsx-a11y

### Task 6.1 — Agregar plugin al `eslint.config.js`
- **Archivos:** `frontend/eslint.config.js`.
- **Acceptance:**
  - Import: `import jsxA11y from "eslint-plugin-jsx-a11y";`
  - Plugin agregado al config flat con reglas core como `warn`:
    - `jsx-a11y/alt-text`
    - `jsx-a11y/anchor-has-content`
    - `jsx-a11y/aria-props`
    - `jsx-a11y/aria-role`
    - `jsx-a11y/label-has-associated-control`
    - `jsx-a11y/role-has-required-aria-props`
    - `jsx-a11y/no-redundant-roles`

### Task 6.2 — Verificar lint
- **Acceptance:**
  - `cd frontend && pnpm lint` exit 0 (warnings de jsx-a11y aceptables, errors NO).
  - Anotar en el commit message **cuántos warnings** emitió jsx-a11y (visibilidad para PR 4).
- **Commit (agrupa 6.1+6.2):** `chore(fe): habilitar eslint-plugin-jsx-a11y (warn inicial)`
  - Body:
    ```
    7 reglas core como warn (alt-text, anchor-has-content, aria-props,
    aria-role, label-has-associated-control, role-has-required-aria-props,
    no-redundant-roles).

    PR 4 sube las core a error tras el a11y sweep.

    Output actual: N warnings (TODO: rellenar con conteo real).
    ```

---

## Bloque 7 — Crear estructura de carpetas

### Task 7.1 — Crear directorios con `.gitkeep`
- **Acceptance:**
  - ```bash
    cd frontend/src && mkdir -p \
      api/queries api/mutations \
      hooks schemas types providers test \
      components/{primitives,layout,feedback,story,form,data,navigation,evaluator,onboarding} \
      lib/constants
    ```
  - Crear `.gitkeep` en cada uno (solo en los que quedan vacíos):
    ```bash
    touch api/queries/.gitkeep api/mutations/.gitkeep \
          schemas/.gitkeep providers/.gitkeep test/.gitkeep \
          components/{primitives,layout,feedback,story,form,data,navigation,evaluator,onboarding}/.gitkeep
    ```
  - (Las carpetas `hooks/`, `types/`, `lib/constants/` se llenan en bloques siguientes, no llevan `.gitkeep`.)
  - `git status` muestra los nuevos `.gitkeep`.
  - `cd frontend && pnpm build` exit 0.
- **Commit:** `chore(fe): crear estructura de carpetas del refactor (placeholders)`
  - Body:
    ```
    Carpetas para la arquitectura objetivo del refactor:

    src/api/{queries,mutations}/ — capa de datos (PR 2)
    src/hooks/                    — hooks custom (PR 1+)
    src/schemas/                  — Zod schemas (PR 2+)
    src/types/                    — types compartidos (PR 1+)
    src/providers/                — top-level providers (PR 2)
    src/test/                     — Vitest setup + MSW handlers (PR 2)
    src/components/{primitives,layout,feedback,story,form,data,navigation,evaluator,onboarding}/
                                  — composiciones propias (PR 3+)
    src/lib/constants/            — magic strings/arrays (PR 1)

    Cada carpeta vacia lleva .gitkeep para que git la trackee.
    ```

---

## Bloque 8 — Mover hooks de `lib/` a `hooks/`

### Task 8.1 — Auditar imports relativos en los hooks
- **Acceptance:**
  - Para cada `frontend/src/lib/use*.ts`: grep de imports `from "./` o `from "../`.
  - Anotar cuáles hay que reescribir a `@/...` absoluto antes del mover.
  - (Si todos son absolutos `@/...`, esta task se cierra sin cambios.)

### Task 8.2 — Mover hooks con `git mv`
- **Acceptance:**
  - ```bash
    cd frontend/src
    git mv lib/useDelayedEvalNavigation.ts hooks/useDelayedEvalNavigation.ts
    git mv lib/useFocusTrap.ts hooks/useFocusTrap.ts
    git mv lib/useListDensity.ts hooks/useListDensity.ts
    git mv lib/useMediaQuery.ts hooks/useMediaQuery.ts
    git mv lib/useReducedMotion.ts hooks/useReducedMotion.ts
    git mv lib/useSimulatedProgress.ts hooks/useSimulatedProgress.ts
    git mv lib/useTransitionNavigate.ts hooks/useTransitionNavigate.ts
    ```
  - Ajustar imports internos según Task 8.1 si hubo relativos.

### Task 8.3 — Crear re-exports temporales en `lib/`
- **Acceptance:**
  - Para cada hook movido, crear `frontend/src/lib/useX.ts` con:
    ```ts
    // @deprecated: importar desde @/hooks/useX — re-export se elimina en PR 2
    export * from "@/hooks/useX";
    ```
  - 7 archivos creados (uno por hook).

### Task 8.4 — Verificar build + typecheck + smoke
- **Acceptance:**
  - `cd frontend && pnpm build` exit 0.
  - `cd frontend && pnpm typecheck` exit 0.
  - Smoke con MCP: navegar `/` (usa hooks de scroll/media-query), `/dashboard`, `/evaluacion`, `/mis-generaciones`. Snapshot de cada uno comparable con baseline.
- **Commit (agrupa 8.1-8.4):** `refactor(fe): mover hooks de lib/ a hooks/ (re-export temporal)`
  - Body:
    ```
    Hooks ahora viven en su carpeta canónica:

    lib/useDelayedEvalNavigation.ts → hooks/useDelayedEvalNavigation.ts
    lib/useFocusTrap.ts              → hooks/useFocusTrap.ts
    lib/useListDensity.ts            → hooks/useListDensity.ts
    lib/useMediaQuery.ts             → hooks/useMediaQuery.ts
    lib/useReducedMotion.ts          → hooks/useReducedMotion.ts
    lib/useSimulatedProgress.ts      → hooks/useSimulatedProgress.ts
    lib/useTransitionNavigate.ts     → hooks/useTransitionNavigate.ts

    lib/useX.ts queda como re-export temporal (@deprecated) para no
    romper imports existentes. PR 2 los elimina cuando migre pages a TQ.

    components.json ya tenia el alias hooks: @/hooks.
    ```

---

## Bloque 9 — Extraer constantes a `lib/constants/`

### Task 9.1 — Auditar definiciones inline de NOTE_COLORS, MODE_LABELS, STEP_KEYS
- **Acceptance:**
  - Grep en `frontend/src/` para encontrar definiciones (no imports) de:
    - `NOTE_COLORS` o `noteColors`
    - `MODE_LABELS` o `modeLabels`
    - `STEP_KEYS` o `stepKeys`
  - Anotar archivos y si hay valores divergentes entre páginas.
  - **Si hay divergencia**: parar y consultar cuál es el canónico. (Riesgo del plan.)

### Task 9.2 — Crear archivos en `lib/constants/`
- **Archivos:**
  - `frontend/src/lib/constants/note-colors.ts` (con NOTE_COLORS canónicos)
  - `frontend/src/lib/constants/modes.ts` (con MODE_LABELS canónicos)
  - `frontend/src/lib/constants/steps.ts` (con STEP_KEYS canónicos)
  - `frontend/src/lib/constants/routes.ts` (con ROUTES tipadas)
- **Acceptance:**
  - 4 archivos creados con contenido del plan.md (sección C9).

### Task 9.3 — Reemplazar usos por imports
- **Acceptance:**
  - Para cada archivo identificado en Task 9.1: reemplazar la definición inline por:
    ```ts
    import { NOTE_COLORS } from "@/lib/constants/note-colors";
    ```
  - Eliminar las definiciones inline duplicadas.
  - Grep final: `grep -rE "const NOTE_COLORS|const MODE_LABELS|const STEP_KEYS" frontend/src/` solo debe matchear los archivos en `lib/constants/`.

### Task 9.4 — Verificar build + typecheck + smoke
- **Acceptance:**
  - `cd frontend && pnpm build` exit 0.
  - `cd frontend && pnpm typecheck` exit 0.
  - Smoke con MCP de las páginas afectadas: MisGeneraciones, Evaluacion, Requerimiento. Verificar visualmente que colores de marcas, labels de modos y nombres de steps se ven igual.
- **Commit (agrupa 9.1-9.4):** `refactor(fe): extraer magic strings/arrays a lib/constants/`
  - Body:
    ```
    Centralizar constantes que estaban duplicadas o inline:

    - NOTE_COLORS  (estaba duplicado en Evaluacion + MisGeneraciones)
    - MODE_LABELS  (estaba inline en varios lugares)
    - STEP_KEYS    (estaba inline en Requerimiento)
    - ROUTES       (paths tipadas, nuevo)

    Elimina duplicacion. Centraliza la fuente de verdad para tipos
    derivados (NoteColor, StepKey). Routes tipadas evitan typos.
    ```

---

## Bloque 10 — Script de codegen openapi

### Task 10.1 — Crear `frontend/scripts/codegen-openapi.mjs`
- **Archivos:** `frontend/scripts/codegen-openapi.mjs` (nuevo).
- **Acceptance:**
  - Contenido según plan.md (sección C10): fetch del openapi, validación de respuesta, generación con `openapi-typescript`, escritura a `frontend/src/types/api.gen.ts` con header `// GENERATED — NO EDITAR`.

### Task 10.2 — Crear stub vacío de `types/api.gen.ts`
- **Archivos:** `frontend/src/types/api.gen.ts` (nuevo).
- **Acceptance:**
  - Contenido:
    ```ts
    // GENERATED — NO EDITAR. Regenerar con: pnpm codegen
    // Stub inicial: vacío hasta el primer codegen contra docker up.
    export {};
    ```

### Task 10.3 — Verificar codegen sin docker (error claro)
- **Acceptance:**
  - `docker compose down` (si está up) — o cambiar `OPENAPI_URL` a puerto cerrado.
  - `cd frontend && pnpm codegen` exit 1.
  - Output incluye "Levantar el backend con: docker compose up".
- **No commit** (verificación).

### Task 10.4 — Verificar codegen con docker (genera real)
- **Acceptance:**
  - `docker compose up -d` (si está down).
  - `cd frontend && pnpm codegen` exit 0.
  - `frontend/src/types/api.gen.ts` ahora tiene tipos reales (cientos de líneas).
  - **NO commitear el archivo lleno en este commit** (es C12).
  - Restaurar el stub vacío con `git checkout frontend/src/types/api.gen.ts` antes del commit de este bloque.
- **No commit en este bloque** (el commit del archivo lleno es C12).
- **Commit del bloque 10 (agrupa 10.1+10.2 + las verifs 10.3+10.4):** `feat(fe): script de codegen de tipos backend (openapi-typescript)`
  - Body:
    ```
    Script de codegen + stub inicial vacio de types/api.gen.ts.

    El script lee /openapi.json del backend (default
    http://127.0.0.1:8000/openapi.json, override por env OPENAPI_URL),
    genera tipos TS con openapi-typescript y escribe a api.gen.ts
    con header "GENERATED — NO EDITAR".

    Si docker no esta up, error claro con instruccion de levantarlo.

    El archivo api.gen.ts se llena en el commit C12 (separado para
    blame limpio: este commit es solo infra, el siguiente es la
    primera generacion real).
    ```

---

## Bloque 11 — Stubs en `types/`

### Task 11.1 — Crear `types/api.ts`, `types/domain.ts`, `types/ui.ts`
- **Archivos:**
  - `frontend/src/types/api.ts`
  - `frontend/src/types/domain.ts`
  - `frontend/src/types/ui.ts`
- **Acceptance:**
  - Contenido stubs según plan.md (sección C11):
    - `api.ts`: re-export desde `./api.gen` (vacío por ahora).
    - `domain.ts`: `export type ID = string;`
    - `ui.ts`: `export type Size = "sm" | "md" | "lg";`
  - `cd frontend && pnpm typecheck` exit 0.
- **Commit:** `feat(fe): stubs iniciales de types/ (api, domain, ui)`
  - Body:
    ```
    Stubs iniciales del modulo types/ para la arquitectura objetivo:

    - api.ts:    re-export del codegen (vacio hasta C12)
    - domain.ts: types de dominio no derivables del backend
                 (placeholder: ID. Crecen en PR 2-7 con Character,
                 Mark, ScoreDimension, etc.)
    - ui.ts:     variants comunes (placeholder: Size. Crecen en PR 3
                 con Tone, Density, etc.)
    ```

---

## Bloque 12 — Generar y commitear `types/api.gen.ts` lleno

### Task 12.1 — Asegurar docker up
- **Acceptance:**
  - `docker compose ps` muestra `web` running.

### Task 12.2 — Correr codegen real
- **Acceptance:**
  - `cd frontend && pnpm codegen` exit 0.
  - `frontend/src/types/api.gen.ts` tiene >100 exports: `grep -c "export" frontend/src/types/api.gen.ts > 100`.

### Task 12.3 — Verificar idempotencia
- **Acceptance:**
  - Re-correr `cd frontend && pnpm codegen` → `git status frontend/src/types/api.gen.ts` clean.

### Task 12.4 — Verificar build + typecheck
- **Acceptance:**
  - `cd frontend && pnpm typecheck` exit 0.
  - `cd frontend && pnpm build` exit 0.
- **Commit (agrupa 12.1-12.4):** `feat(fe): generar types/api.gen.ts contra docker actual`
  - Body:
    ```
    Primera generacion real de tipos desde el OpenAPI del backend
    (post-refactor DB: 6 PG ENUMs, 26 migrations, mypy strict 100%).

    N exports generados (TODO: rellenar con conteo real).

    Idempotente: re-correr pnpm codegen no genera diff. Esto es la
    base para que PR 2 reemplace todos los types manuales de
    lib/api.ts por imports desde types/api.ts.
    ```

---

## Bloque 13 — Mock inicial de tokens

### Task 13.1 — Crear `assets/mocks/README.md`
- **Archivos:** `assets/mocks/README.md` (nuevo).
- **Acceptance:**
  - Contenido según plan.md (sección C13).
  - Lista al `01-design-tokens-showcase.html` como primer mock.

### Task 13.2 — Crear `assets/mocks/01-design-tokens-showcase.html`
- **Archivos:** `assets/mocks/01-design-tokens-showcase.html` (nuevo).
- **Acceptance:**
  - HTML autocontenido (Tailwind v4 vía CDN script o tokens CSS inline copiados de `frontend/src/index.css`).
  - Renderiza:
    - Tipografías Fraunces (display, h1-h3), Source Serif 4 (body), Geist (sans, badges), Geist Mono (code)
    - Paleta oklch: bg, bg-sunk, surface, surface-raised, ink (4 levels), accent (warm + cool), mark, danger, success — cada token con su nombre y valor
    - Radii xs/sm/md/lg/xl con muestras
    - Shadows sm/md/lg/inset
    - Motion: 3 botones con `ease-out`/`ease-spring` y duraciones diferentes (demo visual)
  - Abre con doble click en browser sin necesidad de docker — render OK, sin errors en consola.
- **Verificación visual con MCP:**
  - `mcp__playwright__browser_navigate file:///path/to/assets/mocks/01-design-tokens-showcase.html`
  - `mcp__playwright__browser_take_screenshot` → screenshot guardado en `assets/screenshots/` (o donde corresponda) para referencia futura.
- **Commit (agrupa 13.1+13.2):** `chore(mocks): overview de tokens del DS en assets/mocks/`
  - Body:
    ```
    Primer mock visual del refactor: showcase de los tokens actuales
    del DS (paleta oklch + tipografias Fraunces/Geist + radii + shadows
    + motion).

    Sirve como referencia base. Los proximos PRs traen mocks de
    primitives (PR 3) y paginas refactorizadas (PRs 4-8).

    README.md de la carpeta indexa los mocks por PR.
    ```

---

## Bloque 14 — Verificación final del PR

### Task 14.1 — Quality gates
- **Acceptance:**
  - `cd frontend && pnpm install --frozen-lockfile` → OK
  - `cd frontend && pnpm build` → 0 errors
  - `cd frontend && pnpm typecheck` → 0 errors
  - `cd frontend && pnpm lint` → 0 errors (warnings de jsx-a11y aceptables)
  - `cd frontend && pnpm format:check` → clean
  - `cd frontend && pnpm codegen` → 0 diff post-run

### Task 14.2 — Docker build verde
- **Acceptance:**
  - `docker compose down && docker compose up --build` exit 0.
  - App responde en `http://localhost`.

### Task 14.3 — Smoke E2E manual con MCP Playwright
- **Acceptance:**
  - Navegar cada ruta con `mcp__playwright__browser_navigate` y `browser_snapshot`:
    - `/` (evaluator-public)
    - `/login`
    - `/registro`
    - `/dashboard` (con auth)
    - `/requerimiento`
    - `/mis-generaciones`
    - `/evaluacion`
    - `/evaluadores`
    - `/admin`
    - `/documentacion`
  - Cada una renderiza igual que pre-PR (comparar con screenshots de referencia si tomamos previos).
  - Console: sin errors críticos (warnings de jsx-a11y en dev aceptables).

### Task 14.4 — Verificar mock visual
- **Acceptance:**
  - Abrir `assets/mocks/01-design-tokens-showcase.html` en browser → render correcto, paleta y tipografía coinciden con la app.

### Task 14.5 — Update memoria sobre pnpm (NO commit al repo)
- **Acceptance:**
  - Editar la nota local del asistente (fuera del repo):
    cambiar "npm install después de shadcn add" → "pnpm install después de shadcn add".
  - Este cambio es local de Claude Code, NO va al repo (la carpeta de memory no se versiona).

### Task 14.6 — Crear PR interno
- **Acceptance:**
  - `gh pr create --base refactor/fe-architecture --head refactor/fe-arch-pr1-foundation --title "refactor(fe): PR 1 — Foundation (pnpm + deps + estructura)" --body "..."`
  - Body incluye:
    - Resumen de los 13 commits
    - Tabla de antes/después del Dockerfile
    - Lista de deps agregadas/eliminadas
    - Screenshot del `01-design-tokens-showcase.html`
    - Link al SDD: `docs/specs/2026-05-18-fe-arch-pr1-foundation/`
    - Checklist de quality gates verdes
- **Commit:** N/A (es operación de gh CLI).

### Task 14.7 — Esperar OK del humano + merge
- **Acceptance:**
  - Review humana del PR interno.
  - OK explícito.
  - `gh pr merge <N> --merge` (no squash, para preservar los 13 commits atómicos en la rama padre `refactor/fe-architecture`).
- **No commit** (es operación de merge).

---

## Checklist final pre-merge del PR 1

```
[ ] Bloque 0: rama del PR creada
[ ] Bloque 1: pnpm canonico (Dockerfile + delete package-lock)  → C1
[ ] Bloque 2: deps base instaladas                              → C2
[ ] Bloque 3: deps huerfanas eliminadas                         → C3
[ ] Bloque 4: config Prettier (sin aplicar)                     → C4
[ ] Bloque 5: Prettier aplicado al codebase                     → C5
[ ] Bloque 6: jsx-a11y habilitado (warn)                        → C6
[ ] Bloque 7: estructura de carpetas creada                     → C7
[ ] Bloque 8: hooks movidos de lib/ a hooks/                    → C8
[ ] Bloque 9: constantes extraidas a lib/constants/             → C9
[ ] Bloque 10: codegen script + stub vacio api.gen.ts           → C10
[ ] Bloque 11: stubs de types/ (api, domain, ui)                → C11
[ ] Bloque 12: api.gen.ts lleno + commiteado                    → C12
[ ] Bloque 13: mock inicial de tokens                           → C13
[ ] Bloque 14.1: quality gates verdes
[ ] Bloque 14.2: docker compose up --build verde
[ ] Bloque 14.3: smoke MCP de 10 rutas OK
[ ] Bloque 14.4: mock HTML abre OK
[ ] Bloque 14.5: memoria actualizada (local de Claude)
[ ] Bloque 14.6: PR interno creado
[ ] Bloque 14.7: OK humano + merge a refactor/fe-architecture
```

---

**Próximo paso:** review humana de estas tasks → si OK, paso a **FASE 4 (IMPLEMENT)**. La IMPLEMENT ejecuta las tasks en orden, parando al final de cada bloque para verificar y agrupar commits.
