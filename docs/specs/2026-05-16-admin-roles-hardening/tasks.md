# TASKS — Endurecer el sistema de roles admin/usuario

**Fecha:** 2026-05-16
**Spec:** [`spec.md`](spec.md) — **Plan:** [`plan.md`](plan.md)
**Estado:** TASKS (esperando OK del humano)

Cada tarea: archivos, criterio de done, test asociado. Orden = dependencias. Email de ejemplo en `.env.example`: `lucho.capretti@gmail.com`.

---

## A · Backend: bootstrap por env

### A.1 — Constantes de evento
- **Archivo:** `infrastructure/audit_events.py` (NUEVO)
- **Done:** exporta `ADMIN_ROLE_GRANTED = "ADMIN_ROLE_GRANTED"` y `ADMIN_ROLE_REVOKED = "ADMIN_ROLE_REVOKED"`. Nada más.
- **Test:** ninguno (constantes).

### A.2 — Helper de repo `get_by_email_alive` (case-insensitive)
- **Archivo:** `infrastructure/repositories/admin_repository.py` (o `user_repository.py` si existe).
- **Done:** `def get_by_email_alive(db, email: str) -> Optional[User]` que busca `lower(email)=lower(:email) AND deleted_at IS NULL`. Si ya existe equivalente, reusar; documentar reuso en el commit.
- **Test:** cubierto por A.5.

### A.3 — `admin_bootstrap.py`
- **Archivo:** `infrastructure/services/admin_bootstrap.py` (NUEVO)
- **Done:** `bootstrap_admins_from_env(db: Session) -> list[uuid.UUID]` según pseudocódigo del PLAN. Lee `BOOTSTRAP_ADMIN_EMAILS`. Idempotente: si email no matchea user vivo → warning + skip; si ya es admin → skip silencioso; si no-admin vivo → promueve. `db.commit()` sólo si hubo cambios. Loggea cantidad final y lista de promovidos.
- **Test:** A.5.

### A.4 — Lifespan hook en `app_factory.py`
- **Archivo:** `infrastructure/api/app_factory.py`
- **Done:** usar `@asynccontextmanager` + `FastAPI(lifespan=…)`. Adentro, abrir una `SessionLocal()` corta, `try` llamar `bootstrap_admins_from_env`, `except Exception` log y seguir, `finally close()`. La app **no** debe fallar al arrancar si el bootstrap explota.
- **Test:** smoke manual ("`docker compose up` levanta limpio aún con env vacía").

### A.5 — Tests del bootstrap
- **Archivo:** `scripts/test-admin-roles/01-bootstrap.sh` (NUEVO, mismo patrón que `scripts/test-hardening/`)
- **Done:** script bash que con `psql`/curl verifica 3 escenarios contra DB de test:
  1. Limpia admins, set env `BOOTSTRAP_ADMIN_EMAILS` a un email existente vivo, restart container, query `SELECT count(*) FROM users WHERE is_admin AND deleted_at IS NULL` → ≥1.
  2. Set env a email inexistente, restart → logs contienen "no matchea", app responde 200 en `/api/public/health`.
  3. Set env vacía, restart → app levanta, logs informativos.
- **Nota:** script en `scripts/`, no en `tests/` (separado del código de app per [[feedback]]).

---

## B · Backend: invariante "último admin" + audit

### B.1 — `SetAdminResult` sentinel
- **Archivo:** `infrastructure/repositories/admin_repository.py` (cerca de `set_admin`).
- **Done:** dataclass con `kind: Literal["changed", "noop", "not_found", "last_admin"]` y `user: Optional[User]`. Factories: `.changed(u)`, `.noop(u)`, `.not_found()`, `.last_admin_violation()`.
- **Test:** cubierto por B.3.

### B.1.bis — Helper `_super_admin_emails()` + variant `super_admin_protected`
- **Archivo:** `infrastructure/repositories/admin_repository.py`
- **Done:**
  - Helper `_super_admin_emails() -> frozenset[str]` que parsea `SUPER_ADMIN_EMAILS` (lowercase, trim, split por coma).
  - Agregar `"super_admin_protected"` al `Literal` de `SetAdminResult.kind`.
- **Test:** cubierto por B.4.

### B.2 — `set_admin` con `FOR UPDATE` + invariante
- **Archivo:** `infrastructure/repositories/admin_repository.py:984-993`
- **Done:** firma `set_admin(self, db, *, user_id, value) -> SetAdminResult`. Implementación según PLAN: `SELECT … FOR UPDATE`, early-return noop si `is_admin==value`, **antes** del check del último admin (sólo cuando `value=False`) validar que `user.email.lower() not in _super_admin_emails()` — si está, devolver `kind="super_admin_protected"`. Luego conteo de otros admins vivos y eventual `kind="last_admin"`. **No** llama a `db.commit()` (lo hace el router).
- **Test:** B.3.

### B.3 — Router `admin_set_user_role` con audit
- **Archivo:** `infrastructure/api/routers/admin.py:331-355`
- **Done:**
  - Eliminar el check `admin.id == user_id and body.is_admin is False` (lo cubre B.2).
  - Switch sobre `result.kind`:
    - `not_found` → 404.
    - `super_admin_protected` → 403 con detail `"Este usuario es super-administrador y su rol no puede revocarse."`.
    - `last_admin` → 400 con detail `"No podés revocar al último administrador; promové a otro usuario antes."`.
    - `noop` → devolver dict sin audit.
    - `changed` → `AuditRepository().add_activity(db, user_id=admin.id, event_type=ADMIN_ROLE_GRANTED if value else ADMIN_ROLE_REVOKED, metadata_json={"target_user_id": str(user.id), "target_email": user.email})`, después `db.commit()`, return dict.
- **Test:** B.4.

### B.4 — Test integración del PATCH
- **Archivo:** `scripts/test-admin-roles/02-set-admin-invariant.sh` (NUEVO)
- **Done:**
  1. Login admin, crear user dummy, PATCH `is_admin=true` → 200; query `user_activity_events` → fila `ADMIN_ROLE_GRANTED` con `metadata_json.target_user_id` correcto.
  2. PATCH al mismo user `is_admin=true` de nuevo → 200, no fila nueva (noop).
  3. PATCH `is_admin=false` → 200, fila `ADMIN_ROLE_REVOKED`.
  4. Revocar al admin único (Luciano) → 400, detail contiene "último administrador".
  5. (Limpia el user dummy via soft-delete o ignorar.)

### B.5 — Playwright E2E
- **Archivo:** `tests/e2e/specs/14-admin-roles.spec.ts` (NUEVO)
- **Done:** un test que use fixture admin existente:
  - PATCH promover usuario de prueba → assert `is_admin=true` en response, assert evento en `/api/admin/recent-activity`.
  - PATCH revocar → assert evento `ADMIN_ROLE_REVOKED`.
  - Con 1 admin, PATCH revoke al admin → 400.
- **Importante:** no romper el admin actual de la DB de dev. El usuario de prueba se crea con email único y se soft-deletea al final o se deja inerte.

---

## C · Frontend (minimal)

### C.1 — Propagar `detail` del 400 en toggle de admin
- **Archivo:** `frontend/src/pages/Admin.tsx` (alrededor de líneas 776-810 donde maneja el toggle).
- **Done:** verificar que el `catch` extrae `error.detail` y lo muestra en el toast/alert. Si hoy ya muestra `error.message`, asegurar que `api.ts` ponga el `detail` del backend ahí. **No** hardcodear el texto.
- **Test:** manual + cubierto por la respuesta del backend en B.4.

### C.2 — i18n fallback
- **Archivo:** `frontend/src/locales/{es,en}.json`
- **Done:** agregar `admin.errors.lastAdmin` (es: "No podés revocar al último administrador; promové a otro antes."; en: "Can't revoke the last admin; promote another user first."). Sólo se usa si el backend no devuelve `detail`.

---

## D · Docs + config

### D.1 — `.env.example`
- **Done:** agregar:
  ```
  # Emails que el sistema promueve a admin al arrancar (coma-separados).
  # Sólo afecta usuarios vivos y aún no-admin; es idempotente.
  BOOTSTRAP_ADMIN_EMAILS=lucho.capretti@gmail.com
  ```

### D.2 — `docs/ADMIN_RECOVERY.md` (NUEVO)
- **Done:** ~40 líneas. Tres secciones: (1) qué hace `BOOTSTRAP_ADMIN_EMAILS`, (2) cómo recuperarte si perdés acceso (set env → registrar/usar cuenta existente → restart), (3) cómo agregar a tutores/compañeros (opción panel admin vs env var).

### D.3 — `CLAUDE.md`
- **Done:** sección "Decisiones de diseño vivas" — reemplazar la línea de "único admin" por:
  > Admins se gestionan con `users.is_admin`. Bootstrap inicial por env var `BOOTSTRAP_ADMIN_EMAILS` (lista coma-separada). Invariante: siempre ≥ 1 admin vivo (el PATCH lo enforza). Audit en `user_activity_events` (`ADMIN_ROLE_GRANTED/REVOKED`).

### D.4 — Nota en migración 0007
- **Archivo:** `alembic/versions/20260423_0007_users_is_admin.py`
- **Done:** una línea de comentario al lado de `SEED_ADMIN_EMAIL` aclarando que el bootstrap canónico hoy vive en `infrastructure/services/admin_bootstrap.py`. No tocar el código de la migración (es historia).

### D.5 — Memoria del proyecto
- **Archivo:** `~/.claude/projects/.../memory/project_admin_user.md`
- **Done:** actualizar para decir "admins se bootstrap via `BOOTSTRAP_ADMIN_EMAILS`; cuenta principal sigue siendo `lucho.capretti+tesis@gmail.com` (registrada en DB)". Mencionar el invariante.

---

## E · Smoke + PR

### E.1 — Smoke manual
1. `docker compose up --build`.
2. Login con Luciano → entrar a `/admin` → ok.
3. Crear usuario dummy (registro normal).
4. Promover dummy via panel → ver evento en actividad reciente.
5. Revocar dummy → ver evento.
6. Intentar revocar a Luciano → 400, ver toast.
7. Apagar app, set `BOOTSTRAP_ADMIN_EMAILS=lucho.capretti+tesis@gmail.com,dummy@…`, `docker compose up` → log de bootstrap promoviendo dummy (si no era admin).

### E.2 — PR
- Título: `feat(admin): bootstrap por env + invariante último admin + audit`.
- Body: cita el spec, lista de cambios, smoke checklist, links al SPEC/PLAN/TASKS.
- Sin trailer `Co-Authored-By`.

---

## Resumen de archivos tocados

**NUEVOS (6):**
- `infrastructure/audit_events.py`
- `infrastructure/services/admin_bootstrap.py`
- `scripts/test-admin-roles/01-bootstrap.sh`
- `scripts/test-admin-roles/02-set-admin-invariant.sh`
- `tests/e2e/specs/14-admin-roles.spec.ts`
- `docs/ADMIN_RECOVERY.md`

**MODIFICADOS (~8):**
- `infrastructure/api/app_factory.py` (lifespan)
- `infrastructure/repositories/admin_repository.py` (set_admin + helper)
- `infrastructure/api/routers/admin.py` (audit + 400 mapping)
- `alembic/versions/20260423_0007_users_is_admin.py` (comentario)
- `.env.example`
- `frontend/src/pages/Admin.tsx` (verificar propagación de detail)
- `frontend/src/locales/{es,en}.json` (fallback i18n)
- `CLAUDE.md`

**Sin schema nuevo. Sin migración nueva. Sin tocar tu cuenta admin.**
