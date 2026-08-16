# SPEC — Endurecer el sistema de roles admin/usuario

**Fecha:** 2026-05-16
**Rama:** `feature/no-task/admin-roles`
**Estado:** SPECIFY (esperando OK del humano)

## Contexto

El proyecto ya distingue `users.is_admin` (booleano, migración 0007) y bloquea endpoints `/api/admin/*` con la dependencia `AdminUser` (`infrastructure/api/dependencies.py:36-45`). El frontend gatea las páginas con `RequireAdmin` y muestra/oculta UI con `user?.is_admin`. Funciona, pero tiene cuatro grietas que el usuario quiere cerrar antes de seguir construyendo encima:

1. **El admin inicial está hardcodeado en la migración** (`alembic/versions/20260423_0007_users_is_admin.py:22` → `SEED_ADMIN_EMAIL = "lucho.capretti+tesis@gmail.com"`). Eso filtra el email personal al historial git, no se puede customizar por entorno, y no sirve si en algún momento se corre la migración sobre una DB fresca donde ese usuario aún no existe (queda sin admin, app inusable).
2. **Riesgo de quedarse sin admins.** Hoy sólo se bloquea la auto-revocación. Si en algún punto hay 2+ admins, A puede revocar a B sin chequeos y después no auto-revocarse — pero el modelo mental de "siempre hay ≥1 admin vivo" no está garantizado por el sistema.
3. **No hay forma de recuperar el bootstrap** si el admin único se borra (soft delete) o pierde acceso al email. Hoy haría falta meter SQL a mano.
4. **No hay audit trail** de cambios de rol. Si mañana hay más de un admin, no podés trazar quién promovió a quién.

El usuario fue explícito: "no quiero perder mi cuenta", "esta hardcodeado mi user y no me gusta", "no tiene que ser algo super complicado pero sí que pueda usarse y no se vaya a romper, firme y útil pero no super complejo". → Solución mínima viable, no RBAC genérico.

## Objetivos

- **O1:** Que el admin inicial se resuelva por configuración (env var), no por valor literal en la migración.
- **O2:** Que el sistema garantice que **siempre haya al menos un admin vivo** (no soft-deleted).
- **O3:** Que existe una vía documentada y simple para recuperar el bootstrap si se pierde el último admin.
- **O4:** Auditar cada cambio de rol (`role granted` / `role revoked`) en `user_activity_events` con el actor y el target.
- **O5:** No romper la cuenta admin existente del usuario.
- **O6 (super-admin):** El dueño del proyecto (Luciano) tiene un rol inmutable: **nadie puede revocarle el admin**, ni él mismo. Pero él sí puede revocar a cualquier admin no-super. La lista de super-admins se gestiona por env var (sin schema nuevo) para que sea fácilmente reconfigurable si mañana se delega el proyecto.

## No-objetivos

- RBAC con N roles (editor, viewer, etc.). Quedan dos roles: admin / user.
- Permisos granulares por endpoint más allá del flag actual.
- Invitaciones por email, SSO, 2FA o flujos de signup admin-only.
- UI nueva más allá de mostrar el audit log en el panel admin si encaja barato.
- Migrar el seed existente (la fila de Luciano ya está marcada `is_admin=true` y eso queda intacto).

## Criterios de aceptación

### A1 — Bootstrap por configuración
- `BOOTSTRAP_ADMIN_EMAIL` (env var) define el email del admin inicial. Default vacío.
- Al arrancar la app, si **no existe ningún `users.is_admin=true AND deleted_at IS NULL`**, y la env var apunta a un usuario vivo en `users`, ese usuario se promueve a admin (idempotente).
- Si la env var está vacía o el email no matchea ningún usuario vivo, **se loguea un warning** y la app sigue arrancando (la migración legacy ya garantiza la cuenta de Luciano).
- La migración 0007 deja de ser la fuente de verdad: agregamos una nueva migración (0013) que **no toca datos** sino que documenta el cambio (o, alternativamente, dejamos 0007 como está y el bootstrap del startup lo cubre — decisión queda para PLAN).

### A2 — Invariante "siempre hay un admin"
- `PATCH /api/admin/users/{id}` con `is_admin=false` rechaza con HTTP 400 si el target es **el último admin vivo**, mostrando un mensaje claro ("No podés revocar al último administrador; promové a otro usuario antes").
- La protección existente de auto-revocación se mantiene pero pasa a ser un caso particular del nuevo chequeo.
- Se considera "admin vivo" a `is_admin=true AND deleted_at IS NULL`.

### A2.bis — Super-admin inmutable
- Env var `SUPER_ADMIN_EMAILS` (coma-separada): los emails listados son super-admins.
- `PATCH /api/admin/users/{id}` con `is_admin=false` sobre un super-admin devuelve **HTTP 403** con detail `"Este usuario es super-administrador y su rol no puede revocarse."`. La protección aplica a cualquier actor, incluido el propio super-admin (no se puede auto-revocar).
- Promoción (`is_admin=true`) sobre un super-admin funciona normal (es noop si ya es admin).
- No hay columna nueva: el set de super-admins se evalúa al request leyendo la env. Cambiar quién es super-admin requiere editar `.env` + restart.

### A3 — Recuperación documentada
- En `docs/ADMIN_RECOVERY.md` (nuevo) o en una sección de `docs/DATABASE.md`, se documenta el procedimiento de emergencia: setear `BOOTSTRAP_ADMIN_EMAIL`, registrar usuario con ese email si no existe, reiniciar contenedor. Una página, no más.

### A4 — Audit trail de cambios de rol
- Cada `PATCH /api/admin/users/{id}` exitoso (promoción o revocación) inserta una fila en `user_activity_events`:
  - `user_id`: el actor (quien hace el PATCH).
  - `event_type`: `ADMIN_ROLE_GRANTED` o `ADMIN_ROLE_REVOKED`.
  - `metadata_json`: `{"target_user_id": "<uuid>", "target_email": "<email>"}`.
- Visible en el panel admin sin cambios estructurales nuevos (ya hay vista de actividad reciente — sumar los tipos a la lista).

### A5 — No regresión del flujo actual
- Login + acceso al panel admin del usuario actual sigue funcionando exactamente igual.
- E2E existentes (Playwright) pasan sin cambios.
- Cambios DB: sólo agrega filas a `user_activity_events`; no toca columnas existentes.

### A6 — Tests
- Test unitario / integración del bootstrap (3 casos: sin admins + email válido → promueve; sin admins + email inválido → warning; con admins existentes → no-op).
- Test del invariante "último admin" (PATCH revoca → 400).
- Playwright E2E corto: login admin → ver fila de audit `ADMIN_ROLE_GRANTED` luego de promover un usuario de prueba → revocar → ver `ADMIN_ROLE_REVOKED` y comprobar que no se puede revocar al último.

## Riesgos y mitigaciones

- **Bootstrap auto-promueve a un usuario que no debería ser admin** si la env var está mal configurada en prod. → Mitigación: el bootstrap **sólo corre cuando hay 0 admins vivos**. En estado normal nunca se dispara.
- **Race condition entre dos requests concurrentes revocando admins.** → Mitigación: el chequeo del "último admin" se hace dentro de la misma transacción con `SELECT FOR UPDATE` sobre `users WHERE is_admin=true`.
- **Migración que toca datos existentes.** → Evitamos. Si se necesita migración, sólo agrega índice o constraint, no muta filas.

## Open questions para PLAN

1. ¿Bootstrap como hook de FastAPI startup, o como CLI separado (`python -m infrastructure.cli.bootstrap_admin`)? Defaulteo a **startup hook** porque es lo más simple y no requiere paso manual; la CLI separada agrega valor en CI/CD pero el usuario pidió no over-engineerear.
2. ¿La auditoría usa `user_activity_events` (ya existe) o tabla nueva `admin_audit_log`? Defaulteo a **reusar** — menos schema nuevo, mismo panel, suficiente.
3. ¿Hay valor en mostrar en el frontend "tu sesión es admin desde ..."? Probablemente no para este sprint.
