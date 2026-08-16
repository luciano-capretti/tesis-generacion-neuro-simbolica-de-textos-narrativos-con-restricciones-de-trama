# e2e — tests end-to-end del backend

Suite de Playwright que pega contra la app corriendo en Docker Compose y
verifica en **DB** que cada flow deja el sistema consistente. Cubre
auth, generación de cuentos (modos simple y multi-candidato), edición,
evaluación humana, soft-delete y un smoke final de invariantes.

## Precondiciones

1. Tener la app arriba:
   ```bash
   docker compose up --build -d
   docker compose ps   # web (healthy) + db (healthy)
   ```
2. Tener configurada al menos una LLM key en el `.env` (los tests 03/04/05/06/07/09
   generan cuentos reales — cada corrida completa cuesta < USD 0.10).
3. Node 20+ y npm instalados localmente.

## Instalación

Desde este directorio (`tests/e2e`):

```bash
npm install
npx playwright install chromium    # navegador (aunque hoy todos los tests son via API)
```

## Correr

```bash
# Todos los specs, en orden (workers: 1 para aislar data).
npm test

# Un solo spec por nombre (regex sobre el título del describe).
npm run test:one -- "03 · Generación modo 0"

# Modo UI interactivo de Playwright.
npm run test:ui

# Ver el reporte HTML del último run.
npm run test:report
```

## Estructura

```
tests/e2e/
├── helpers/
│   ├── auth.ts       # uniqueEmail / registerUser / loginUser / createAndLogin
│   ├── db.ts         # pool pg + query/rowCount/fetchRow/waitFor
│   └── fixtures.ts   # custom test(): expone authedApi + authedUser por spec
└── specs/
    ├── 01-health.spec.ts                    # /api/health 200 + body
    ├── 02-auth.spec.ts                      # register/409/login/race/cookie/logout
    ├── 03-generate-mode0.spec.ts            # generación simple (sin judge)
    ├── 04-generate-mode3-judge.spec.ts      # judge single-candidate
    ├── 05-generate-multi-candidate.spec.ts  # multi_eval_payload_json
    ├── 06-list-and-filters.spec.ts          # /api/my/generations + filtros
    ├── 07-edit-document.spec.ts             # PATCH + nueva revisión + marks
    ├── 09-human-evaluation.spec.ts          # POST /api/human-evaluation + snapshot
    ├── 10-soft-delete-flow.spec.ts          # soft-delete manual + re-registro
    ├── 11-persistence-invariants.spec.ts    # FKs + invariantes cross-tabla + duplicados
    ├── 12-pair-set-null-migration.spec.ts   # pares sobreviven borrado de generación (SET NULL)
    └── 13-evaluator-ux-hardening.spec.ts    # hardening UX del flujo del evaluador público
```

No hay spec 08 — las annotations hoy viven dentro de `body_aux_json.marks` del
documento, así que se testean como parte de `07-edit-document.spec.ts`.

## Aislamiento y data entre corridas

- Cada spec crea su propio user con email `e2e-<timestamp>-<hex>@test.invalid`.
- `workers: 1` en `playwright.config.ts`: los tests corren en serie para que
  los asserts contra DB no se pisen entre specs.
- **No se limpia nada al final** — útil para investigar fallos. Si querés
  resetear, bajá la DB:

  ```bash
  docker compose down -v
  docker compose up -d
  ```

## Variables de entorno

Todas opcionales; los defaults matchean `docker-compose.yml`:

| Var | Default | Uso |
|---|---|---|
| `E2E_BASE_URL` | `http://localhost:8000` | URL de la app bajo test |
| `E2E_DB_HOST` | `localhost` | Host de Postgres |
| `E2E_DB_PORT` | `5432` | Puerto de Postgres |
| `E2E_DB_USER` | `tesis` | User de Postgres |
| `E2E_DB_PASSWORD` | `tesis` | Password de Postgres |
| `E2E_DB_NAME` | `tesis` | Database |
| `E2E_WEB_CONTAINER` | `web` | Nombre del servicio web en docker compose |
| `E2E_COMPOSE_CMD` | `docker compose` | Override si usás `docker-compose` viejo |

## Troubleshooting

- **"connection refused" al arrancar**: la app no está levantada o está en
  `starting`. Esperá a que `docker compose ps` diga `healthy`.
- **Tests de generación timeout**: el LLM tarda más que `timeout: 90_000`.
  Subí el timeout del spec correspondiente o usá un modelo más rápido.
- **`ix_users_email` duplicate key en downgrade de la migración 0004**: hay
  filas con mismo email (una viva, una deleted). Limpiá con
  `DELETE FROM users WHERE deleted_at IS NOT NULL;` antes del downgrade.
