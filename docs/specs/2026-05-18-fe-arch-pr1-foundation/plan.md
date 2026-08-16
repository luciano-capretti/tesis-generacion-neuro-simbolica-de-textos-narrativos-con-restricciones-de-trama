# Plan: PR 1 — Foundation del refactor FE

**Spec:** [`spec.md`](./spec.md)
**Rama:** `refactor/fe-arch-pr1-foundation` (sale de `refactor/fe-architecture`)
**Estado:** **PLAN** — pendiente OK humano antes de avanzar a TASKS.

## Decisiones técnicas confirmadas (cerradas en el SPECIFY)

| # | Pregunta | Decisión | Por qué |
|---|---|---|---|
| 1 | Lockfile pnpm en sync? | Sí, no resync | `pnpm install --frozen-lockfile` pasó en 1.7s |
| 2 | Versión de pnpm en Dockerfile | **`pnpm@10.29.2`** (pin exacto) | Es la versión local; reproducibilidad del build de CI/prod |
| 3 | Bundle analyzer | **Sí, en este PR** | Low-cost (1 devDep); útil desde PR 2 para monitorear bundle |
| 4 | Ubicación de mocks | **Flat en `assets/mocks/`** | Hasta tener >10 mocks; después agruparemos por PR |
| 5 | `types/api.gen.ts` vacío + lleno | **2 commits separados** | Blame limpio (un commit = un cambio semántico) |
| 6 | MCP Playwright | **Conectado tras fix `--headless`** | Disponible para verificación visual al final del PR |

## Estrategia general

- **13 commits atómicos**, cada uno bisect-friendly.
- Convención: Conventional Commits (`feat`, `fix`, `chore`, `refactor`, `style`, `docs`).
- Sin `Co-Authored-By`, author `Luciano Capretti <lucho.capretti@gmail.com>`.
- **Quality gate por commit**: `pnpm build` + `pnpm typecheck` verdes antes de pushear. En commits que tocan código de runtime (hooks movidos, constantes extraídas), también **smoke manual** de las páginas afectadas.
- **Push al final de cada bloque** (no commit-by-commit), para que el CI/visualización en GitHub vea grupos coherentes.

## Orden de ejecución (13 commits)

```
C1  chore(fe): migrar npm → pnpm (Dockerfile + eliminar package-lock.json)
       ↓ [docker compose up --build verde]
C2  feat(fe): instalar deps base del refactor
       ↓ [pnpm build verde]
C3  chore(fe): eliminar deps huerfanas
       ↓ [pnpm build + smoke manual de pages]
C4  chore(fe): config Prettier + plugin Tailwind class sorting (sin aplicar)
       ↓ [pnpm format:check muestra diff esperado]
C5  style(fe): aplicar Prettier al codebase (auto-format aislado)
       ↓ [pnpm build verde, sin cambios funcionales]
C6  chore(fe): habilitar eslint-plugin-jsx-a11y (warn inicial)
       ↓ [pnpm lint pasa, warnings visibles]
C7  chore(fe): crear estructura de carpetas del refactor (.gitkeep)
       ↓ [git status muestra estructura]
C8  refactor(fe): mover hooks de lib/ a hooks/ (re-export temporal)
       ↓ [pnpm build + typecheck + smoke manual]
C9  refactor(fe): extraer magic strings/arrays a lib/constants/
       ↓ [pnpm build + typecheck + smoke manual]
C10 feat(fe): script de codegen de tipos backend (openapi-typescript)
       ↓ [script ejecuta sin docker → error claro; con docker → genera api.gen.ts]
C11 feat(fe): stubs iniciales de types/ (api, domain, ui)
       ↓ [pnpm typecheck verde]
C12 feat(fe): generar types/api.gen.ts contra docker actual
       ↓ [pnpm codegen → 0 diff posterior; pnpm typecheck verde]
C13 chore(mocks): overview de tokens del DS en assets/mocks/
       ↓ [HTML abre en browser, muestra paleta/typo/radii correctamente]
```

## Descomposición técnica detallada por commit

### C1 — `chore(fe): migrar npm → pnpm (Dockerfile + eliminar package-lock.json)`

**Archivos:**
- `Dockerfile` (líneas 6-8): cambiar `RUN npm ci` y `RUN npm run build` por:
  ```dockerfile
  RUN corepack enable && corepack prepare pnpm@10.29.2 --activate
  COPY frontend/package.json frontend/pnpm-lock.yaml ./
  RUN pnpm install --frozen-lockfile
  COPY frontend ./
  RUN pnpm build
  ```
  (ajustar `COPY` según el contexto actual del Dockerfile — verificar primero)
- Eliminar `frontend/package-lock.json`.
- `.dockerignore` (verificar que `node_modules` esté ignorado; si no, agregarlo).

**Verificación:**
- `docker compose up --build` levanta sin errores.
- App responde en `http://localhost` con la home pública.
- Smoke: navegar `/` y `/login` para confirmar que sirve el bundle nuevo.

**Riesgo:** Si el `Dockerfile` actual asume `node_modules` desde un volume o monta de otra manera, el COPY puede no andar igual. Mitigación: leer el Dockerfile completo antes del commit y adaptar.

**Tamaño**: ~10 líneas de Dockerfile + delete de package-lock.json.

---

### C2 — `feat(fe): instalar deps base del refactor`

**Comando único:**
```bash
cd frontend && pnpm add @tanstack/react-query @tanstack/react-query-devtools \
  && pnpm add -D prettier prettier-plugin-tailwindcss eslint-plugin-jsx-a11y \
       openapi-typescript msw @testing-library/react @testing-library/user-event \
       @testing-library/jest-dom rollup-plugin-visualizer
```

Nota: `@types/node` ya está si está en devDeps (verificar; si no, agregar). `rollup-plugin-visualizer` viene en este commit (Q3 confirmada).

**Archivos:** `frontend/package.json` + `frontend/pnpm-lock.yaml`.

**Verificación:**
- `pnpm build` pasa.
- `pnpm install --frozen-lockfile` pasa (lockfile commiteado).

**Riesgo:** Peer dependency conflicts (especialmente con `msw` que pide ciertas versiones de `typescript`/`node`). Mitigación: pnpm avisa explícitamente; resolver con `--legacy-peer-deps` si hace falta o pinear versiones.

---

### C3 — `chore(fe): eliminar deps huerfanas`

**Comando único:**
```bash
cd frontend && pnpm remove @iconify/react @tanstack/react-router @types/react-router-dom
```

**Archivos:** `frontend/package.json` + `frontend/pnpm-lock.yaml`.

**Verificación:**
- `grep -r "@iconify/react\|@tanstack/react-router" frontend/src` → 0 resultados.
- `pnpm build` pasa.
- Smoke manual de cada ruta principal (porque `@types/react-router-dom` v5 desinstalado puede afectar tipos en runtime imports).

**Riesgo:** Algún tipo importado desde `@types/react-router-dom` puede romper. Mitigación: `pnpm typecheck` debe pasar; si rompe, ese import usaba el tipo v5 — reemplazar por el tipo equivalente de `react-router-dom` v7 (que trae sus propios tipos).

---

### C4 — `chore(fe): config Prettier + plugin Tailwind class sorting`

**Archivos nuevos:**
- `frontend/.prettierrc.json`:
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
- `frontend/.prettierignore`:
  ```
  dist/
  node_modules/
  coverage/
  storybook-static/
  src/types/api.gen.ts
  pnpm-lock.yaml
  package-lock.json
  ```

**Archivos modificados:**
- `frontend/package.json` (scripts):
  ```json
  {
    "scripts": {
      "format": "prettier --write .",
      "format:check": "prettier --check .",
      "typecheck": "tsc -b --noEmit",
      "codegen": "node scripts/codegen-openapi.mjs",
      "test": "vitest",
      "test:e2e": "playwright test"
    }
  }
  ```

**Verificación:**
- `pnpm format:check` muestra **diff esperado** (todo el codebase, porque aún no se aplicó).
- `pnpm typecheck` (con script nuevo) pasa.

**Riesgo:** Conflicto entre Prettier y reglas de Eslint (stylistic). Mitigación: instalar `eslint-config-prettier` solo si hay conflicto real al correr `pnpm lint` en C6.

---

### C5 — `style(fe): aplicar Prettier al codebase (auto-format)`

**Comando único:**
```bash
cd frontend && pnpm format
```

**Verificación:**
- `pnpm build` + `pnpm typecheck` verdes (Prettier no debería cambiar semántica).
- `git diff --stat HEAD~1 -- frontend/src` muestra muchos archivos modificados pero con cambios de espaciado/comillas/orden de clases Tailwind.
- Smoke manual rápido: ver un par de páginas para confirmar que no se rompió nada visual.

**Riesgo:** Algún archivo (especialmente CSS con `@apply`) puede tener orden de clases re-ordenado que cambie especificidad. Mitigación: `tailwindcss` plugin reordena por orden semántico Tailwind, no por especificidad CSS — el output visual debe ser idéntico. Si veo algo raro, lo aíslo.

**Tamaño**: posiblemente +1000/-1000 líneas (mostly whitespace). Commit grande pero 100% format.

---

### C6 — `chore(fe): habilitar eslint-plugin-jsx-a11y (warn inicial)`

**Archivos:** `frontend/eslint.config.js`.

**Cambio:**
```js
import jsxA11y from "eslint-plugin-jsx-a11y";

export default [
  // ...config actual...
  {
    plugins: { "jsx-a11y": jsxA11y },
    rules: {
      // Empezar laxo: warn, no error
      "jsx-a11y/alt-text": "warn",
      "jsx-a11y/anchor-has-content": "warn",
      "jsx-a11y/aria-props": "warn",
      "jsx-a11y/aria-role": "warn",
      "jsx-a11y/label-has-associated-control": "warn",
      "jsx-a11y/role-has-required-aria-props": "warn",
      "jsx-a11y/no-redundant-roles": "warn",
    },
  },
];
```

**Verificación:**
- `pnpm lint` pasa con 0 errors (warnings aceptables, los listamos en el commit message como deuda visible).

**Riesgo:** Bajo. Si alguna regla detecta tantos casos que el lint se vuelve ruidoso, cambiar esa regla a `off` temporalmente y dejar para PR 4 (a11y sweep formal).

---

### C7 — `chore(fe): crear estructura de carpetas del refactor (.gitkeep)`

**Carpetas a crear con `.gitkeep`:**
```
frontend/src/api/queries/.gitkeep
frontend/src/api/mutations/.gitkeep
frontend/src/hooks/.gitkeep
frontend/src/schemas/.gitkeep
frontend/src/types/.gitkeep
frontend/src/providers/.gitkeep
frontend/src/test/.gitkeep
frontend/src/components/primitives/.gitkeep
frontend/src/components/layout/.gitkeep
frontend/src/components/feedback/.gitkeep
frontend/src/components/story/.gitkeep
frontend/src/components/form/.gitkeep
frontend/src/components/data/.gitkeep
frontend/src/components/navigation/.gitkeep
frontend/src/components/evaluator/.gitkeep
frontend/src/components/onboarding/.gitkeep
frontend/src/lib/constants/.gitkeep
```

**Verificación:**
- `git status` muestra los `.gitkeep` agregados.
- `pnpm build` pasa (sin cambios funcionales).

**Riesgo:** Nulo. Solo creación de placeholders.

---

### C8 — `refactor(fe): mover hooks de lib/ a hooks/ (re-export temporal)`

**Movimientos (`git mv`):**
```
frontend/src/lib/useDelayedEvalNavigation.ts  → frontend/src/hooks/useDelayedEvalNavigation.ts
frontend/src/lib/useFocusTrap.ts              → frontend/src/hooks/useFocusTrap.ts
frontend/src/lib/useListDensity.ts            → frontend/src/hooks/useListDensity.ts
frontend/src/lib/useMediaQuery.ts             → frontend/src/hooks/useMediaQuery.ts
frontend/src/lib/useReducedMotion.ts          → frontend/src/hooks/useReducedMotion.ts
frontend/src/lib/useSimulatedProgress.ts      → frontend/src/hooks/useSimulatedProgress.ts
frontend/src/lib/useTransitionNavigate.ts     → frontend/src/hooks/useTransitionNavigate.ts
```

**Crear re-exports temporales** en `frontend/src/lib/`:
```ts
// frontend/src/lib/useMediaQuery.ts
// @deprecated: importar desde @/hooks/useMediaQuery — re-export se elimina en PR 2
export * from "@/hooks/useMediaQuery";
```
(uno por cada hook movido)

**Verificación:**
- `pnpm build` + `pnpm typecheck` pasan (los re-exports preservan compatibilidad).
- Smoke manual de las páginas que más usan estos hooks (Home, EvaluatorApp, Acceso) para confirmar que el comportamiento es idéntico.
- `git log --follow` en los archivos movidos muestra historia preservada (porque usamos `git mv`).

**Riesgo:** Si algún hook tiene import relativo a otro archivo en `lib/`, el path puede romperse. Mitigación: verificar imports internos de cada hook movido y ajustar a `@/...` absoluto.

---

### C9 — `refactor(fe): extraer magic strings/arrays a lib/constants/`

**Archivos nuevos:**
- `frontend/src/lib/constants/note-colors.ts`:
  ```ts
  // Colores de notas/marks compartidos entre Evaluacion y MisGeneraciones
  export const NOTE_COLORS = [
    "amber", "rose", "violet", "emerald", "sky", "slate",
  ] as const;
  export type NoteColor = (typeof NOTE_COLORS)[number];
  ```
- `frontend/src/lib/constants/modes.ts`:
  ```ts
  export const MODE_LABELS: Record<string, string> = {
    "0": "Base",
    "3": "Con personajes guiados",
    "4": "Con AoIs explícitos",
  };
  ```
- `frontend/src/lib/constants/steps.ts`:
  ```ts
  // Steps del wizard de Requerimiento
  export const STEP_KEYS = ["config", "characters", "aois", "mode", "review"] as const;
  export type StepKey = (typeof STEP_KEYS)[number];
  ```
- `frontend/src/lib/constants/routes.ts`:
  ```ts
  export const ROUTES = {
    home: "/dashboard",
    login: "/login",
    registro: "/registro",
    evaluator: "/",
    requerimiento: "/requerimiento",
    misGeneraciones: "/mis-generaciones",
    evaluacion: "/evaluacion",
    evaluadores: "/evaluadores",
    documentacion: "/documentacion",
    admin: {
      root: "/admin",
      users: (id: string) => `/admin/users/${id}`,
      stories: (id: string) => `/admin/stories/${id}`,
      pairs: "/admin/pairs",
      pair: (id: string) => `/admin/pairs/${id}`,
    },
  } as const;
  ```

**Reemplazos:**
- Grep `NOTE_COLORS\|MODE_LABELS\|STEP_KEYS` en `frontend/src/` para encontrar definiciones inline.
- Reemplazar por imports desde `@/lib/constants/...`.
- Eliminar las definiciones inline duplicadas.

**Verificación:**
- `grep -rE "NOTE_COLORS|MODE_LABELS|STEP_KEYS" frontend/src` solo muestra imports y definiciones en `lib/constants/`.
- `pnpm build` + `pnpm typecheck` pasan.
- Smoke manual: las páginas afectadas (MisGeneraciones, Evaluacion, Requerimiento) renderizan igual.

**Riesgo:** Si los valores actuales tienen pequeñas diferencias entre páginas (ej: `NOTE_COLORS` con orden distinto entre Evaluacion y MisGeneraciones), unificarlos puede causar cambios visuales sutiles. Mitigación: revisar AMBAS definiciones antes de unificar y elegir la canónica con criterio.

---

### C10 — `feat(fe): script de codegen de tipos backend (openapi-typescript)`

**Archivo nuevo:** `frontend/scripts/codegen-openapi.mjs`
```js
#!/usr/bin/env node
/**
 * Genera frontend/src/types/api.gen.ts desde el OpenAPI del backend.
 * Requiere docker compose up corriendo.
 *
 * Uso: pnpm codegen
 * Override URL: OPENAPI_URL=http://otro:puerto/openapi.json pnpm codegen
 */
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import openapiTS, { astToString } from "openapi-typescript";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OPENAPI_URL = process.env.OPENAPI_URL || "http://127.0.0.1:8000/openapi.json";
const OUTPUT = resolve(__dirname, "../src/types/api.gen.ts");

async function main() {
  // Verificar que el backend responde
  try {
    const res = await fetch(OPENAPI_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    console.error(`[codegen] No se pudo leer ${OPENAPI_URL}`);
    console.error(`[codegen] ${err.message}`);
    console.error(`[codegen] Levantar el backend con: docker compose up`);
    process.exit(1);
  }

  const ast = await openapiTS(new URL(OPENAPI_URL));
  const header = `// GENERATED — NO EDITAR. Regenerar con: pnpm codegen\n// Source: ${OPENAPI_URL}\n\n`;
  await writeFile(OUTPUT, header + astToString(ast));
  console.log(`[codegen] OK → ${OUTPUT}`);
}

main().catch((err) => {
  console.error("[codegen] Error:", err);
  process.exit(1);
});
```

**Crear stub vacío** de `frontend/src/types/api.gen.ts`:
```ts
// GENERATED — NO EDITAR. Regenerar con: pnpm codegen
// Stub inicial: vacío hasta que el codegen se corra contra docker up (commit C12).
export {};
```

**Verificación:**
- `pnpm codegen` sin docker → exit 1 con mensaje claro.
- `pnpm codegen` con docker → exit 0 + escribe `types/api.gen.ts` con tipos. (Pero NO commiteamos el archivo lleno en este commit — eso es C12.)

**Riesgo:** Si `openapi-typescript@7` cambió API respecto al snippet (api `astToString` puede ser distinto). Mitigación: leer el README oficial antes y ajustar.

---

### C11 — `feat(fe): stubs iniciales de types/ (api, domain, ui)`

**Archivos nuevos:**
- `frontend/src/types/api.ts`:
  ```ts
  // Re-export limpio de los tipos generados.
  // Cuando api.gen.ts esté lleno (PR 2 lo usa intensivamente), aquí van helpers tipo:
  //   export type LoginRequest = paths["/api/auth/login"]["post"]["requestBody"]["content"]["application/json"];
  // Por ahora, stub.
  export type {} from "./api.gen";
  ```
- `frontend/src/types/domain.ts`:
  ```ts
  // Tipos de dominio no derivables del backend.
  // Crecerán en PR 2-7 con: Character, Mark, ScoreDimension, etc.
  export type ID = string;
  ```
- `frontend/src/types/ui.ts`:
  ```ts
  // Variants comunes de UI compartidos entre componentes.
  // Crecerán en PR 3 con: Tone, Density, etc.
  export type Size = "sm" | "md" | "lg";
  ```

**Verificación:**
- `pnpm typecheck` pasa.
- `pnpm build` pasa.

**Riesgo:** Nulo.

---

### C12 — `feat(fe): generar types/api.gen.ts contra docker actual`

**Comando único:**
```bash
docker compose up -d   # asegurar que esté up (si no lo está)
cd frontend && pnpm codegen
```

**Archivo modificado:** `frontend/src/types/api.gen.ts` (pasa de stub vacío a archivo lleno con todos los tipos).

**Verificación:**
- `grep -c "export" frontend/src/types/api.gen.ts` > 100 (debería tener cientos de tipos).
- `pnpm typecheck` pasa (api.ts re-export sigue válido).
- Re-correr `pnpm codegen` → `git status` clean (idempotente).

**Riesgo:** El backend puede tener algún endpoint con schema raro que rompa el generator. Mitigación: si pasa, revisar el endpoint problemático y reportar (puede ser bug del backend o limitación del generator).

**Tamaño**: archivo grande (probablemente 1000-3000 LOC), pero generado.

---

### C13 — `chore(mocks): overview de tokens del DS en assets/mocks/`

**Archivos nuevos:**
- `assets/mocks/README.md`:
  ```markdown
  # Mocks visuales del refactor FE

  HTML estáticos para preview rápido (abrir doble click en browser, no requieren docker).

  ## Índice

  - [01-design-tokens-showcase.html](../../../assets/mocks/01-design-tokens-showcase.html) — Paleta + tipografía + radii del DS actual (referencia base)

  ## Convención

  - Numerados por PR del refactor: `0N-<nombre>.html` donde N = PR.
  - PR 1 (Foundation): showcase de tokens (referencia base, sin cambios visuales).
  - PR 3+: mocks específicos de primitives, layouts y páginas refactorizadas.
  ```

- `assets/mocks/01-design-tokens-showcase.html`: autocontenido (incluye Tailwind v4 CDN para que los utility classes funcionen sin build), muestra:
  - Tipografía: Fraunces (display), Source Serif 4 (body), Geist (sans), Geist Mono (mono) con escala completa
  - Paleta: bg/sunk/surface/raised, ink (4 niveles), accent warm + cool, mark, danger, success — cada uno con su token name y valor oklch
  - Radii: xs/sm/md/lg/xl
  - Shadows: sm/md/lg/inset/focus-warm/focus-cool
  - Motion: ease-out, ease-spring, dur-fast/base/slow (con animación de demo)

**Verificación:**
- Abrir el `.html` con doble click → render correcto, sin errors en consola.

**Riesgo:** Nulo (es contenido estático).

---

## Resumen de impacto por bloque del SPECIFY

| Bloque SPECIFY | Items | Commits que los cubren |
|---|---|---|
| A. Alineación pnpm | 1-5 | C1 + memoria local del usuario (post-merge) |
| B. Dependencias | 6-9 | C2 + C3 |
| C. Configs | 10-13 | C4 + C6 |
| D. Reformat | 14 | C5 |
| E. Estructura de carpetas | 15 | C7 |
| F. Mover hooks | 16-18 | C8 |
| G. Constantes a lib/constants/ | 19-21 | C9 |
| H. Script codegen | 22 | C10 |
| I. Stubs types/ | 23-26 | C10 (stub vacío) + C11 + C12 (lleno) |
| J. Mocks | 27-28 | C13 |
| K. Verificación final | 29-35 | Posterior a C13 (no es commit, es checklist) |

## Verificación final del PR (post-C13)

Antes de abrir el PR interno y mergear:

1. `cd frontend && pnpm install --frozen-lockfile` → OK
2. `cd frontend && pnpm build` → 0 errors
3. `cd frontend && pnpm typecheck` → 0 errors
4. `cd frontend && pnpm lint` → 0 errors (warnings de jsx-a11y aceptables)
5. `cd frontend && pnpm format:check` → clean
6. `cd frontend && pnpm codegen` (contra docker up) → escribe `api.gen.ts` sin cambios respecto al commit (idempotente)
7. `docker compose up --build` → levanta limpio
8. Smoke manual (con MCP Playwright si está cargado, sino manual en browser):
   - `/` → evaluator-public se ve igual
   - `/login` + `/registro` → forms funcionan
   - `/dashboard` → home autenticada se ve igual
   - `/requerimiento` → form wizard funciona
   - `/mis-generaciones` → lista renderiza
   - `/evaluacion` → puedo entrar a un cuento propio
   - `/evaluadores` → setup renderiza
   - `/admin` → dashboard renderiza
   - `/documentacion` → renderiza
9. Abrir `assets/mocks/01-design-tokens-showcase.html` en browser → render OK.

## Riesgos globales y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Dockerfile actual asume estructura diferente al snippet de C1 | Media | Alta (build de docker rompe) | Leer Dockerfile completo antes; adaptar COPY/RUN según contexto |
| Peer dep conflict al instalar nuevas deps en C2 | Media | Bajo | pnpm avisa; resolver con override o versión pineada |
| `@types/react-router-dom` v5 eliminado rompe algún import implícito | Baja | Media | typecheck atrapa; reemplazar por tipos nativos de v7 |
| Prettier reformatea algo crítico (raro) | Muy baja | Bajo | build + smoke después de C5 |
| jsx-a11y satura el lint con warnings | Baja | Bajo | Si pasa, bajar reglas más ruidosas a off temporal |
| Algún hook migrado en C8 tiene import relativo a otro archivo en lib/ | Media | Bajo | Pre-commit: grep de imports relativos en los hooks afectados |
| C9: unificar constantes con valores divergentes entre páginas causa cambio visual | Baja | Bajo | Revisar AMBAS definiciones; elegir canónica con criterio |
| Backend con schema raro rompe `openapi-typescript` en C12 | Baja | Medio | Revisar endpoint problemático; reportar y skipear si bug del generator |
| Commit aislado de Prettier (C5) deja blame con TODOS los archivos modificados | Alta | Bajo (por diseño) | Esa es exactamente la intención; documentar en commit message para que reviewers sepan saltarlo en blame |

## Pre-condiciones para arrancar IMPLEMENT (FASE 4)

- Tener docker funcional localmente.
- Tener `pnpm@10.29.2` instalado (`corepack prepare pnpm@10.29.2 --activate`).
- MCP Playwright conectado (para verificación visual en punto 8 de verificación final).
- Estar en rama `refactor/fe-architecture` (la rama del PR 1 se crea al arrancar IMPLEMENT).

---

**Próximo paso:** review humana de este plan → si OK, paso a la fase TASKS (lista granular de tareas con acceptance criteria por cada commit). Si querés ajustar el orden, agrupar commits distinto, o agregar/quitar bloques, decímelo antes de TASKS.
