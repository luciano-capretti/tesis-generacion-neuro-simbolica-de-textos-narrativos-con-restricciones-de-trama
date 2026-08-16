# Spec: Cierre de carry-overs pendientes (batch mayo 2026)

## Objetivo

Cerrar 7 carry-overs de `docs/process/carry-over.md` que quedaron pendientes a lo largo del refactor FE/BE. Son items chicos a medianos, independientes entre sí, que acumulados pesan en la salud del repo (tests defensivos faltantes, navegación rota, deprecation warnings, componentes huérfanos, doc sin actualizar).

Items cubiertos:

| ID    | Tema                                                                                         | Naturaleza          |
|-------|----------------------------------------------------------------------------------------------|---------------------|
| CO-3  | Tests profundos del Mode 4 generation (judge JSON malformado, retry, weighted=0)             | Backend / defensivo |
| CO-10 | Tests CI del round-trip de migrations (`upgrade → downgrade → upgrade`)                      | Backend / defensivo |
| CO-11 | `AdminPairs` / `AdminPairDetail` sin Link en la nav (sólo URL-tipeada)                       | FE / UX             |
| CO-13 | Migrar `components/ui/*` de `React.ElementRef + forwardRef` a `ComponentProps` + ref-as-prop | FE / cosmético      |
| CO-14 | Migrar errores de form de `/Acceso` a `Field.Error` compound                                 | FE / DS             |
| CO-15 | `BreadcrumbsAuto` sin consumers — decidir borrar / mantener                                  | FE                  |
| CO-16 | Documentar excepción "Home pipeline + docs-cta como CSS global" en `frontend/DESIGN.md`     | Docs                |

**Explícitamente fuera de scope**: CO-12 (`<Calendar>` shadcn) — se decide mantener disponible aunque siga sin consumer; el rabbit hole de pulir layout se difiere hasta que aparezca el primer consumer real.

## Supuestos

1. Carpeta de spec en `docs/specs/2026-05-19-carry-over-cleanup/` (slug = sufijo de rama, fecha = SPECIFY).
2. Idioma de artefactos SDD: español (override del repo).
3. La rama actual `chore/carry-over-cleanup` actúa como **umbrella** y se mergea a `main` al final con todo el batch consolidado.
4. Tres sub-PRs apuntan a esta rama umbrella, no a `main` directo. Se mergea cada uno a la umbrella antes de arrancar el siguiente para que los conflictos se resuelvan incrementalmente.
5. Tests usan DB efímera (`test_database_url` fixture existente). La DB `tesis` local nunca se toca.
6. CO-13 sólo afecta typing/forma del componente — el visual y la API pública de cada componente shadcn se preservan idénticos.

## Stack

Sin cambios respecto al repo. Reutilizamos lo que ya está:

- Backend: Python 3.12 + FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL 16 + pytest + pytest-asyncio.
- Frontend: React 19 + TypeScript 5 + Vite + Tailwind + shadcn/ui + React Hook Form + Zod + Vitest + Testing Library + MSW.
- Docker Compose con override `docker-compose.dev.yml` para bind-mount del código.

## Comandos

```bash
# Backend — correr tests nuevos
docker compose exec web pytest tests/unit/db/test_migrations_round_trip.py -v
docker compose exec web pytest tests/unit/stories/test_mode4_edge_cases.py -v

# Backend — full suite (defensivo antes de mergear)
docker compose exec web pytest tests/unit/ -v

# Frontend — typecheck + tests
cd frontend && npx tsc --noEmit
cd frontend && npx vitest run

# Lint / format Python
docker compose exec web ruff check .
docker compose exec web ruff format .
```

## Estructura del proyecto

Archivos a crear/tocar (ámbito acotado, no exhaustivo):

```
docs/
  process/
    carry-over.md                                 ← marcar 7 items como ✅ cerrados
  specs/
    2026-05-19-carry-over-cleanup/                ← spec/plan/tasks de este batch
frontend/
  DESIGN.md                                       ← sección "Excepciones documentadas" (CO-16)
  src/
    components/
      ui/*.tsx                                    ← 37 archivos migrados a ref-as-prop (CO-13)
      BreadcrumbsAuto.tsx                         ← BORRAR si confirmamos sin consumer (CO-15)
    pages/
      Acceso.tsx                                  ← migrar errores a Field.Error compound (CO-14)
      admin/
        Dashboard.tsx (o equivalente)             ← agregar Link a /admin/pairs (CO-11)
    primitives/
      Field/Field.tsx (o equivalente)             ← extender con helpPosition variant si hace falta (CO-14)
tests/
  unit/
    db/test_migrations_round_trip.py              ← NUEVO (CO-10)
    stories/test_mode4_edge_cases.py              ← NUEVO (CO-3)
```

## Estilo de código

Reutilizar las convenciones del repo. Ejemplos breves:

**Tests pytest (CO-10 / CO-3):**

```python
def test_migrations_round_trip_upgrade_downgrade_upgrade(
    alembic_config: Config,
) -> None:
    command.upgrade(alembic_config, "head")
    command.downgrade(alembic_config, "base")
    command.upgrade(alembic_config, "head")
```

**Componentes shadcn migrados (CO-13):**

```tsx
// Antes
const Button = React.forwardRef<
  React.ElementRef<typeof Primitive.button>,
  React.ComponentPropsWithoutRef<typeof Primitive.button>
>(({ className, ...props }, ref) => (
  <Primitive.button ref={ref} className={cn(className)} {...props} />
));
Button.displayName = "Button";

// Después
function Button({
  className,
  ref,
  ...props
}: React.ComponentProps<typeof Primitive.button>) {
  return <Primitive.button ref={ref} className={cn(className)} {...props} />;
}
```

**Field compound (CO-14):**

```tsx
<Field.Root>
  <Field.Label>Email</Field.Label>
  <Field.Control>
    <Input type="email" {...field} />
  </Field.Control>
  {fieldState.error && <Field.Error>{fieldState.error.message}</Field.Error>}
</Field.Root>
```

## Estrategia de testing

- **CO-10**: 2 tests en `tests/unit/db/test_migrations_round_trip.py`:
  - Test 1: `upgrade head` desde base limpio termina sin errores.
  - Test 2: ciclo `upgrade head → downgrade base → upgrade head` clean.
  - Usa el fixture `test_database_url` (DB efímera). Si alguna migration NORM tiene downgrade no-op por diseño (PG `ALTER TYPE`), el test debe seguir pasando porque PG simplemente no toca esos ENUMs en el downgrade.

- **CO-3**: 4 tests unitarios en `tests/unit/stories/test_mode4_edge_cases.py`:
  - `num_candidates=1` → no se llama al juez.
  - Judge devuelve JSON inválido → rationale queda en `null`, no rompe el flow.
  - LLM timeout durante uno de los N candidates → se cancela el resto del fan-out y se propaga error.
  - Selection `weighted` con pesos sumando 0 → división defensiva (fallback uniforme o raise explícito).
  - LLM y juez mockeados via `mock_llm_client` global.

- **CO-13 / CO-14**: cobertura existente (tests de cada componente). Si la migración rompe algún test de tipos o snapshot, ajustar; no agregar nuevos tests.

- **CO-11 / CO-15 / CO-16**: smoke manual + typecheck. No tests nuevos.

## Límites

- **Siempre**:
  - Correr `ruff check` + `ruff format` antes de cada commit Python.
  - Correr `tsc --noEmit` antes de cada commit TS/TSX.
  - Commitear con autoría `Luciano Capretti <lucho.capretti@gmail.com>`, sin `Co-Authored-By`.
  - Cada sub-PR (A/B/C) referencia el spec y lista los CO-X que cierra.
  - Mergear `chore/carry-over-cleanup-*` → `chore/carry-over-cleanup` antes de arrancar el siguiente.

- **Preguntar primero**:
  - Si CO-13 destapa que algún componente shadcn tiene divergencia del template estándar (ej. `<Form>` con su `useFormField` context) que rompe el patrón ref-as-prop directo.
  - Si CO-15 revela que `BreadcrumbsAuto` SÍ se monta en algún layout (`AppShell`/`AdminShell`) que no detecté en el primer grep.
  - Si CO-14 obliga a extender `Field` con un variant nuevo (`helpPosition: "right" | "below"`) que altere otros consumers.

- **Nunca**:
  - Tirar la DB local (`down -v`, `DROP`, `TRUNCATE`).
  - Bumpear `FLOW_VERSION` (la app sigue pre-prod).
  - Cambiar visual de componentes (CO-13 es typing-only, CO-14 puede cambiar markup pero el render visual debe quedar idéntico).
  - Mergear sub-PRs sin OK explícito del usuario.
  - Force-push sobre la rama umbrella una vez compartida.
  - Agregar features fuera de la lista de CO-X de este batch.

## Criterios de éxito

1. `docs/process/carry-over.md` marca CO-3, CO-10, CO-11, CO-13, CO-14, CO-15, CO-16 como `✅ cerrado: ...` con la rama/PR correspondiente.
2. `docker compose exec web pytest tests/unit/ -v` pasa verde, con los nuevos tests de CO-10 y CO-3 incluidos.
3. `cd frontend && npx tsc --noEmit` y `npx vitest run` pasan verde.
4. `frontend/DESIGN.md` tiene una sección "Excepciones documentadas" listando `pipeline.*` y `docs-cta.*`.
5. `/admin/pairs` es alcanzable haciendo click desde el header/dashboard del Admin (smoke manual: levanto docker, navego a `/admin`, veo el Link, click, llego a la página y carga datos).
6. Los 37 archivos `frontend/src/components/ui/*.tsx` no muestran warnings de deprecation `React.ElementRef` en el IDE.
7. `/Acceso` (login + register) muestra los errores de form con el mismo visual que antes pero usando `Field.Error` compound.
8. `BreadcrumbsAuto` está borrado del repo (si confirmamos sin consumer) o documentado como excepción (si encontramos un consumer no visible al primer grep).
9. Rama umbrella `chore/carry-over-cleanup` tiene los 3 sub-PRs mergeados con sus respectivos cierres de CO; la PR umbrella → main pasa CI y queda lista para merge final.

## Preguntas abiertas

- **Diseño del Link a `/admin/pairs`**: ¿Link en el header del Admin Dashboard (tab nuevo) o MetricCard "X pairs evaluados" en el Overview que linkea? Decisión durante PLAN.
- **`<Form>` shadcn con `useFormField` context**: si la migración a ref-as-prop rompe el patrón compound del Form (FormField/FormItem/FormControl/FormDescription/FormMessage), evaluamos: (a) excluir Form del barrido CO-13 y dejarlo como "deferred" del propio CO-13, o (b) refactorear el context. Decisión cuando lleguemos al archivo.
- **`Field` extension para CO-14**: ¿el legacy de Acceso necesita `helpPosition="right"` o el visual actual permite reusar el `Field` compound tal cual está? Verificar leyendo `Acceso.tsx` al arrancar la fase IMPLEMENT.
