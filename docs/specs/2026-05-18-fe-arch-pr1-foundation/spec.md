# Spec: PR 1 — Foundation del refactor FE

**Rama:** `refactor/fe-arch-pr1-foundation` (sale de `refactor/fe-architecture`)
**Spec maestro:** [`../2026-05-17-fe-architecture/`](../2026-05-17-fe-architecture/)
**Origen:** primer PR del refactor integral del frontend según el plan aprobado.
**Estado:** **SPECIFY** — pendiente OK humano antes de avanzar a PLAN.

## Objetivo

Establecer la **base técnica** sobre la cual se van a construir los 7 PRs siguientes del refactor FE. **Nada de este PR cambia funcionalidad ni look visible**: es 100% infra (deps, configs, estructura de carpetas, scripts). El éxito se mide en que tras el merge:

- El build de docker sigue verde y la app funciona idéntica.
- Quedan instaladas todas las herramientas que vamos a usar (TanStack Query, Prettier, jsx-a11y, openapi-typescript, msw, testing-library).
- Quedan eliminadas las deps huérfanas (`@iconify/react`, `@tanstack/react-router`, `@types/react-router-dom`).
- El proyecto está alineado en **pnpm** como package manager canónico (hoy hay estado mixto npm+pnpm).
- La estructura de carpetas objetivo existe (vacía con `.gitkeep` o stubs) para que los próximos PRs solo agreguen archivos, no reorganicen.
- El script `pnpm codegen` funciona contra `/openapi.json` del docker compose y genera `types/api.gen.ts` válido.
- Prettier reformatea el codebase entero en 1 commit aislado (separado del resto).
- jsx-a11y está activo como `warn` en eslint (no bloquea, solo señala).

**Crítico**: ningún cambio de este PR debe modificar comportamiento. Es scaffolding puro. Si algo rompe la UI o el flow, es bug del PR 1, no del refactor.

## Supuestos

1. La rama `refactor/fe-architecture` está limpia y solo contiene los SDDs + skills + `.mcp.json` que ya commiteamos.
2. `main` ya tiene el merge del refactor de DB (`fbbeee0`).
3. El backend FastAPI levanta correctamente con `docker compose up --build` y expone `/openapi.json` en el puerto 8000.
4. El usuario tiene `pnpm` instalado localmente (>=9.0 recomendado).
5. `corepack` está disponible en la imagen Docker (Node 20 base ya lo trae).
6. El `pnpm-lock.yaml` actual en `frontend/` está en sync con `package.json` (sino el primer `pnpm install --frozen-lockfile` falla — caso en que regeneramos lockfile y commiteamos antes).
7. No se publica nada a producción durante este PR.

→ Corregir cualquier supuesto antes de avanzar a PLAN.

## Alcance (in)

### A. Alineación de package manager (pnpm canonical)

1. **Eliminar `frontend/package-lock.json`** (lockfile de npm, duplicado).
2. **Verificar/regenerar `frontend/pnpm-lock.yaml`** con `pnpm install` si está desfasado.
3. **Actualizar `Dockerfile`**: pasar de `RUN npm ci` + `RUN npm run build` a:
   ```
   RUN corepack enable && corepack prepare pnpm@latest --activate
   RUN pnpm install --frozen-lockfile
   RUN pnpm build
   ```
4. **Smoke test**: `docker compose up --build` levanta y la app responde idéntica.
5. **Actualizar memoria** del proyecto (`feedback_shadcn_add.md`): cambiar "npm install después de shadcn add" → "pnpm install después de shadcn add".

### B. Dependencias

6. **Agregar (deps)**: `@tanstack/react-query`, `@tanstack/react-query-devtools`.
7. **Agregar (devDeps)**: `prettier`, `prettier-plugin-tailwindcss`, `eslint-plugin-jsx-a11y`, `openapi-typescript`, `msw`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `@types/node` (si no está).
8. **Eliminar**: `@iconify/react`, `@tanstack/react-router`, `@types/react-router-dom`.
9. **Auditar** que `pnpm build` siga pasando tras cada install/remove (un commit por grupo si hay riesgo, para bisect fácil).

### C. Configs

10. **Crear `frontend/.prettierrc.json`** con `prettier-plugin-tailwindcss` activo + reglas del proyecto (singleQuote: false, semi: true, printWidth: 100, tabWidth: 2).
11. **Crear `frontend/.prettierignore`** ignorando `dist/`, `node_modules/`, `coverage/`, `storybook-static/`, generated files (`api.gen.ts`).
12. **Scripts nuevos en `frontend/package.json`**:
    - `format`: `prettier --write .`
    - `format:check`: `prettier --check .`
    - `typecheck`: `tsc -b --noEmit`
    - `codegen`: `node scripts/codegen-openapi.mjs`
    - `test`: `vitest` (placeholder hasta PR 2)
    - `test:e2e`: `playwright test` (placeholder hasta PR 4)
13. **Actualizar `frontend/eslint.config.js`**: agregar `eslint-plugin-jsx-a11y` con preset `recommended`, reglas core como **warn** (alt-text, anchor-has-content, aria-props, label-has-associated-control, role-has-required-aria-props).

### D. Reformat del codebase

14. **Aplicar `pnpm format`** al codebase entero como **un commit aislado** (`style(fe): aplicar Prettier al codebase (auto-format)`). Esto facilita reviews futuras: cualquier blame queda limpio porque sabés que ese commit es solo formatting.

### E. Estructura de carpetas

15. **Crear directorios con `.gitkeep`** (Git no trackea dirs vacíos):
    ```
    frontend/src/api/{queries,mutations}/
    frontend/src/hooks/
    frontend/src/schemas/
    frontend/src/types/
    frontend/src/providers/
    frontend/src/test/
    frontend/src/components/{primitives,layout,feedback,story,form,data,navigation,evaluator,onboarding}/
    frontend/src/lib/constants/
    ```

### F. Mover hooks de `lib/` a `hooks/`

16. **Mover** `lib/{useDelayedEvalNavigation,useFocusTrap,useListDensity,useMediaQuery,useReducedMotion,useSimulatedProgress,useTransitionNavigate}.ts` → `hooks/`.
17. **Re-export temporal** desde `lib/useX.ts` (1 línea cada uno: `export * from "@/hooks/useX"`) para no romper imports existentes. Marcado con comentario `// @deprecated: importar desde @/hooks/X — re-export se elimina en PR 2`.
18. `pnpm build` y `pnpm typecheck` pasan.

### G. Constantes a `lib/constants/`

19. **Extraer** y centralizar:
    - `NOTE_COLORS` → `lib/constants/note-colors.ts`
    - `MODE_LABELS` → `lib/constants/modes.ts`
    - `STEP_KEYS` (de Requerimiento) → `lib/constants/steps.ts`
    - Path strings tipadas → `lib/constants/routes.ts`
20. Reemplazar usos existentes por imports desde `constants/`.
21. `pnpm build` y `pnpm typecheck` pasan.

### H. Script de codegen openapi (placeholder funcional)

22. **Crear `frontend/scripts/codegen-openapi.mjs`** que:
    - Lee env `OPENAPI_URL` (default: `http://127.0.0.1:8000/openapi.json`).
    - Fetch del JSON. Si responde error o no responde, exit 1 con mensaje claro (`Docker no esta up. Levantar con: docker compose up`).
    - Corre `openapi-typescript` y escribe a `frontend/src/types/api.gen.ts`.
    - Header en el archivo generado: `// GENERATED — NO EDITAR. Regenerar con: pnpm codegen`.

### I. Stubs en `types/`

23. **`types/api.gen.ts`**: generado por el codegen (puede ser inicial vacío si docker no está up al momento del commit; PR 2 lo llena).
24. **`types/api.ts`**: re-exporta types limpios desde `api.gen.ts` (stub: `export type {} from "./api.gen";`).
25. **`types/domain.ts`**: types de dominio no derivables del backend (`Character`, `NoteColor`, `ScoreDimension`). Stub: `export type ID = string;` por ahora.
26. **`types/ui.ts`**: variants comunes. Stub: `export type Size = "sm" | "md" | "lg";`.

### J. Mock inicial en `assets/mocks/`

27. **Crear `assets/mocks/README.md`** con índice + cómo abrir los mocks (instrucción: doble click en el .html, abre en browser sin necesidad de docker).
28. **Crear `assets/mocks/01-design-tokens-showcase.html`**: HTML estático autocontenido que muestra la paleta oklch actual + escala tipográfica Fraunces/Geist + radii + shadows + spacing. Sirve de referencia visual del DS para comparar con futuros mocks.

### K. Verificación final del PR

29. `docker compose up --build` levanta y la app responde igual.
30. Smoke manual: navegar /, /login, /registro, /dashboard, /requerimiento, /mis-generaciones, /evaluacion, /evaluadores, /admin, /documentacion → cada una se ve igual que antes del PR.
31. `cd frontend && pnpm build` → 0 errors.
32. `cd frontend && pnpm typecheck` → 0 errors.
33. `cd frontend && pnpm lint` → 0 errors (warnings de jsx-a11y aceptables, son señal informativa).
34. `cd frontend && pnpm format:check` → clean.
35. `cd frontend && pnpm codegen` → genera `types/api.gen.ts` válido contra docker up.

## Alcance (out — deuda explícita)

- **Crear primitives** (Field, FormRow, etc.) → PR 3.
- **Configurar QueryProvider + AppProviders** → PR 2.
- **Splittear `lib/api.ts`** → PR 2.
- **Instalar shadcn faltantes** (form, radio-group, etc.) → PR 3.
- **Subir reglas jsx-a11y a `error`** → PR 4 (junto con a11y sweep).
- **Tests reales** (unit, integration, e2e) → desde PR 2 en adelante.
- **Reemplazar usos actuales por componentes nuevos** → cada PR de página.
- **Bundle analyzer** (`rollup-plugin-visualizer`) → decisión a tomar al final del PR 1 (es low-cost, si no se incluye queda como carry-over).
- **Eliminar re-exports temporales de hooks** → PR 2 (junto con cambio de imports en pages migradas a TQ).

## Stack (sin cambios respecto al maestro)

Mismo del spec maestro. Versiones target tras este PR:

- `@tanstack/react-query` ^5.x
- `@tanstack/react-query-devtools` ^5.x
- `prettier` ^3.x
- `prettier-plugin-tailwindcss` ^0.6.x
- `eslint-plugin-jsx-a11y` ^6.x
- `openapi-typescript` ^7.x
- `msw` ^2.x
- `@testing-library/react` ^16.x
- `@testing-library/user-event` ^14.x
- `@testing-library/jest-dom` ^6.x

## Comandos

```bash
# Levantar la app (verificación de cada paso)
docker compose up --build

# Tras este PR, los comandos del FE pasan por pnpm
cd frontend && pnpm install
cd frontend && pnpm build
cd frontend && pnpm typecheck
cd frontend && pnpm lint
cd frontend && pnpm format
cd frontend && pnpm format:check
cd frontend && pnpm codegen      # requiere docker up
```

## Estructura del proyecto (archivos afectados)

```
.dockerignore                                        (verificar que ignore node_modules)
Dockerfile                                           (npm ci → pnpm install --frozen-lockfile)
frontend/package.json                                (+/- deps, +scripts)
frontend/pnpm-lock.yaml                              (regenerar si esta desfasado)
frontend/package-lock.json                           (ELIMINAR)
frontend/.prettierrc.json                            (NUEVO)
frontend/.prettierignore                             (NUEVO)
frontend/eslint.config.js                            (+ jsx-a11y)
frontend/scripts/codegen-openapi.mjs                 (NUEVO)
frontend/src/api/{queries,mutations}/.gitkeep        (NUEVO)
frontend/src/hooks/                                  (NUEVO con los useX migrados desde lib/)
frontend/src/schemas/.gitkeep                        (NUEVO)
frontend/src/types/{api.gen.ts, api.ts, domain.ts, ui.ts}  (NUEVO stubs)
frontend/src/providers/.gitkeep                      (NUEVO)
frontend/src/test/.gitkeep                           (NUEVO)
frontend/src/components/{primitives,layout,feedback,story,form,data,navigation,evaluator,onboarding}/.gitkeep  (NUEVO)
frontend/src/lib/constants/{note-colors,modes,steps,routes}.ts  (NUEVO)
frontend/src/lib/use*.ts                             (queda solo como re-export temporal)
docs/specs/2026-05-18-fe-arch-pr1-foundation/{spec,plan,tasks}.md  (NUEVO — este PR)
assets/mocks/README.md                               (NUEVO)
assets/mocks/01-design-tokens-showcase.html          (NUEVO)
```

Sin cambios en:
- `frontend/src/pages/**` (NADA toca el código de páginas en este PR)
- `frontend/src/components/**` (excepto crear las carpetas vacías)
- `frontend/src/App.tsx`, `main.tsx`
- `frontend/src/index.css` (los tokens no se tocan)
- `frontend/components.json`
- Backend Python.

## Estilo de código

- Sin cambios respecto al spec maestro y `CLAUDE.md`.
- Comentarios solo cuando el WHY no es obvio (regla del proyecto).
- Re-exports temporales se marcan con `// @deprecated: importar desde @/hooks/X — se elimina en PR 2`.
- Constantes en mayúsculas snake_case (`NOTE_COLORS`, `MODE_LABELS`); paths en `routes.ts` como objeto tipado: `export const ROUTES = { home: "/dashboard", login: "/login", ... } as const;`.

## Estrategia de testing

- **Vitest setup mínimo**: este PR solo instala `vitest` + testing-library. NO crea tests aún (eso es PR 2).
- **Smoke manual** de cada página tras el último commit (golden path mínimo).
- **Build verde**: cada commit debe pasar `pnpm build` antes de pushear.
- **Docker build verde**: tras la migración a pnpm, `docker compose up --build` debe levantar sin errores en al menos 1 verificación full antes del merge.
- Cero unit tests obligatorios en este PR (queda como deuda explícita: PR 2 trae el primer test real).

## Límites

- **Siempre**: `pnpm build` + `pnpm typecheck` antes de cada commit con cambios sustantivos. Después de cada migración (npm→pnpm, lib/use→hooks/, constants), levantar docker y verificar smoke.
- **Preguntar primero**: agregar deps que no estén en la lista del spec; cambiar el shape de `App.tsx` o `main.tsx`; modificar `index.css` (tokens); tocar el backend.
- **Nunca**: bumpear `FLOW_VERSION`; agregar `Co-Authored-By` en commits; usar `--no-verify`; commitear secrets; mergear sin OK explícito; correr `docker compose down -v` (regla `feedback_db_safety`).

## Criterios de éxito

Verificables al cierre del PR 1:

1. **pnpm canónico**: `package-lock.json` no existe; `pnpm-lock.yaml` sí; `Dockerfile` usa `pnpm install --frozen-lockfile` y `pnpm build`.
2. **Docker verde**: `docker compose up --build` levanta limpio.
3. **Deps target**: `cat frontend/package.json | jq '.dependencies, .devDependencies' | grep -E "@tanstack/react-query|prettier|jsx-a11y|openapi-typescript|msw|@testing-library"` muestra todas las nuevas.
4. **Deps huérfanas eliminadas**: `cat frontend/package.json | grep -E "@iconify/react|@tanstack/react-router|@types/react-router-dom"` no devuelve nada.
5. **Configs presentes**: `.prettierrc.json`, `.prettierignore`, `scripts/codegen-openapi.mjs`, `eslint.config.js` con jsx-a11y.
6. **Estructura creada**: `ls frontend/src/{api,hooks,schemas,types,providers,test,lib/constants}` y `ls frontend/src/components/{primitives,layout,feedback,story,form,data,navigation,evaluator,onboarding}` no devuelven error.
7. **Hooks migrados**: `ls frontend/src/hooks/use*.ts` muestra los 7 hooks; cada `lib/useX.ts` original es ahora un re-export de 1 línea con la marca `@deprecated`.
8. **Constantes extraídas**: grep de `NOTE_COLORS|MODE_LABELS|STEP_KEYS` fuera de `lib/constants/` devuelve solo imports.
9. **Codegen funcional**: `cd frontend && pnpm codegen` contra docker up genera `types/api.gen.ts` con tipos válidos (verificable con `grep -c "export" frontend/src/types/api.gen.ts > 100`).
10. **Quality gates**: `pnpm build`, `pnpm typecheck`, `pnpm lint` (0 errors), `pnpm format:check` (clean).
11. **Smoke manual**: las 10 rutas funcionan idénticas pre-PR.
12. **Mocks**: `assets/mocks/README.md` y `assets/mocks/01-design-tokens-showcase.html` existen y abren correctamente en browser.
13. **PR description**: incluye antes/después del Dockerfile + lista de deps agregadas/eliminadas + screenshot del mock de tokens.

## Preguntas abiertas (cerrar antes de PLAN)

1. **`pnpm-lock.yaml` en sync?** Si al correr `pnpm install --frozen-lockfile` falla, ¿regenero lockfile + commiteo aparte ("chore: resync pnpm-lock") antes del PR, o lo incluyo en el primer commit del PR?
2. **Versión de pnpm en Dockerfile**: ¿pin a versión específica (ej `pnpm@9.15.0`) o `latest`? Mi recomendación: pin para reproducibilidad del build.
3. **Bundle analyzer (`rollup-plugin-visualizer`)**: ¿lo agrego en este PR (low-cost, 1 dev dep) o queda para PR 8? Mi recomendación: este PR, así desde PR 2 lo tenemos disponible.
4. **Path del mock inicial**: ¿`assets/mocks/01-design-tokens-showcase.html` o moverlo bajo otro path (ej `assets/mocks/foundation/`)? Mi recomendación: flat para empezar; agruparemos por PR cuando lleguemos a >10 mocks.
5. **`types/api.gen.ts` en commit inicial vacío vs generado**: ¿lo commito vacío en el primer commit + lleno con `pnpm codegen` en un commit posterior (más limpio para review), o todo en el mismo commit? Mi recomendación: vacío primero, generar después.
6. **MCP Playwright**: ¿está conectado ya o sigue sin cargar? PR 1 SPECIFY no lo necesita; PR 1 IMPLEMENT tampoco lo necesita estrictamente (es scaffolding); pero conviene tenerlo OK antes de PR 2 donde empieza a aportar.

---

**Próximo paso:** review humana de este spec → si OK, paso a la fase PLAN (descomposición técnica + orden + riesgos + decisión final sobre las 6 preguntas abiertas).
