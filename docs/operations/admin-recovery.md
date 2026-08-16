# Admin recovery

Cómo se gestionan los roles admin en este proyecto y cómo recuperarte si perdés acceso.

## Modelo (resumen 1 minuto)

- **Usuario normal**: `users.is_admin=false`. No accede a `/admin` ni a endpoints `/api/admin/*`.
- **Admin**: `users.is_admin=true`. Accede al panel y puede promover/revocar a otros admins.
- **Super-admin** (config): email listado en `SUPER_ADMIN_EMAILS`. Su rol de admin NO se puede revocar (403 desde el PATCH).
- **Invariante**: siempre hay ≥ 1 admin vivo (no soft-deleted). El PATCH bloquea revocar al último admin con 400.

## Variables de entorno relevantes

| Var | Qué hace |
|---|---|
| `BOOTSTRAP_ADMIN_EMAILS` | Lista coma-separada. Al arrancar la app, cada email que sea user vivo y aún no-admin se promueve. Idempotente. |
| `SUPER_ADMIN_EMAILS` | Lista coma-separada. A estos emails no se les puede revocar el rol de admin (ni siquiera ellos mismos). |

Ambas son opcionales. Si faltan, el sistema sigue funcionando con lo que haya en la DB.

## Operaciones comunes

### Sumar un admin nuevo (vía normal)
1. La persona se registra normalmente.
2. Desde `/admin`, en la lista de usuarios, click en "Promover" sobre su fila. Listo.

### Sumar varios admins en batch (deploy nuevo, devops)
1. Agregar emails a `BOOTSTRAP_ADMIN_EMAILS` en `.env` (`a@x.com,b@y.com,…`).
2. Reiniciar el server (`docker compose restart web`).
3. Los emails que ya son user vivo quedan promovidos. Los que aún no se registraron generan un warning en los logs y se promueven en el próximo restart después de que se registren.

### Revocar a alguien
1. Desde `/admin`, click en "Revocar". El backend valida:
   - Si es super-admin → 403.
   - Si es el único admin vivo → 400 ("promové a otro antes").
   - Si está OK → 200 + fila de audit `ADMIN_ROLE_REVOKED`.

### Recuperación: perdí mi cuenta admin
Asumiendo que tu cuenta sigue viva en la DB pero por algún motivo `is_admin=false`:
1. Setear `BOOTSTRAP_ADMIN_EMAILS=<tu_email>` en `.env`.
2. `docker compose restart web`.
3. Loguear normalmente.

Si tu cuenta fue soft-deleteada (`deleted_at IS NOT NULL`):
1. Restaurar via SQL: `UPDATE users SET deleted_at=NULL WHERE lower(email)=lower('<tu_email>');`
2. Mismo bootstrap del paso anterior.

Si la DB está vacía (instalación fresca):
1. Registrarse normalmente con el email del super-admin.
2. Setear `BOOTSTRAP_ADMIN_EMAILS` y `SUPER_ADMIN_EMAILS` con ese email.
3. Restart. La primera vez el bootstrap te promueve.

## Audit trail

Todo cambio de rol exitoso queda en `user_activity_events`:
- `event_type = ADMIN_ROLE_GRANTED` o `ADMIN_ROLE_REVOKED`.
- `user_id` = quien hizo el PATCH (el admin actor).
- `metadata_json = {"target_user_id": "...", "target_email": "..."}`.

Visible en el panel admin, en "Actividad reciente".

**Notas sobre el audit:**

- `target_email` es un **snapshot** al momento del cambio. Si el target después cambia su email, el audit no se actualiza (es por diseño: el audit es inmutable).
- Quien tenga write access al `.env` del server puede agregar emails a `BOOTSTRAP_ADMIN_EMAILS` o `SUPER_ADMIN_EMAILS` y autoasignarse admin. **Tener el `.env` ≡ tener admin.** Tratá ese archivo como un secret.

