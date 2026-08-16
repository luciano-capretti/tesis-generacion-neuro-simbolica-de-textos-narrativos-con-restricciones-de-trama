# PLAN — Endurecer el sistema de roles admin/usuario

**Fecha:** 2026-05-16
**Spec relacionado:** [`spec.md`](spec.md)
**Estado:** PLAN (esperando OK del humano)

## Arquitectura

```
┌──────────── Startup hook (lifespan) ────────────┐
│ bootstrap_admins_from_env(db, BOOTSTRAP_…)     │  ← idempotente, 0 efectos si ya hay admin vivo
└─────────────────────────────────────────────────┘

┌──── PATCH /api/admin/users/{id}  (admin.py) ────┐
│ 1. SELECT … FOR UPDATE en users (lock fila tgt) │
│ 2. AdminRepository.set_admin(..., enforce_last_ │
│    admin_invariant=True)                        │
│ 3. AuditRepository.add_activity(actor, GRANTED/ │
│    REVOKED, {target_user_id, target_email})     │
│ 4. db.commit()                                  │
└─────────────────────────────────────────────────┘
```

Cambios todos del lado backend + 1 doc. **Frontend no se toca** (ya consume el endpoint y muestra `is_admin`; sólo agregamos un mensaje de error claro cuando el backend devuelve 400 de "último admin").

## Decisiones tomadas (resuelven open questions del SPECIFY)

- **OQ1: ¿Startup hook o CLI?** → **Startup hook**, ejecutado dentro de `create_app()` via FastAPI `lifespan`. Razones: cero pasos manuales, idempotente. Si la env var está vacía: log + sigue. Si está mal seteada: warning por email no encontrado + sigue.
- **OQ1b: ¿Un email o varios?** → **Varios.** Env var `BOOTSTRAP_ADMIN_EMAILS` (plural, coma-separada). Pensado para el escenario real: usuario + 2 tutores + 2 compañeros de tesis (5 admins). El hook itera la lista y para cada email que sea **user vivo y no-admin** lo promueve. La guarda "sólo si hay 0 admins" se descarta porque sería incompatible con sumar admins en batch via env. Sigue siendo seguro: el set de emails está bajo control del operador del server (variable de entorno del compose), y `set_admin(value=True)` es idempotente — los que ya son admin no se tocan.
- **OQ2: ¿Audit en `user_activity_events` o tabla nueva?** → **Reusar `user_activity_events`**. Ya tiene `AuditRepository.add_activity(..., event_type, metadata_json)`. Agregamos dos constantes `ADMIN_ROLE_GRANTED` / `ADMIN_ROLE_REVOKED`.
- **OQ3: ¿Mostrar "admin desde …" en frontend?** → **No** en este sprint. El audit log queda accesible vía `GET /api/admin/recent-activity` (que ya muestra `user_activity_events`).
- **Super-admin inmutable (post-PLAN, pedido del usuario):** se agrega env var `SUPER_ADMIN_EMAILS`. Cuando el repo recibe un revoke (`value=False`), antes del check del "último admin" valida que `user.email.lower()` no esté en `SUPER_ADMIN_EMAILS`; si lo está devuelve `kind="super_admin_protected"` y el router mapea a 403 con detail explícito. Aplica a cualquier actor incluyendo el propio super-admin (no auto-revoke). Sin schema nuevo; lectura O(1) por request. Para cambiar el set: editar `.env` y reiniciar. Helper `_super_admin_emails()` en `admin_repository.py` parsea la env (split + lowercase + frozenset).
- **Migración 0007 hardcoded:** **se deja como está**. Es historia. La cuenta de Luciano ya está promovida; ninguna corrida futura de la migración 0007 sobre el mismo schema vuelve a tocar nada (es idempotente por el `UPDATE WHERE`). Sí agregamos una **nota** en el docstring de esa migración explicando que el bootstrap canónico vive ahora en el startup hook. No agregamos migración nueva (no hay cambios de schema).

## Componentes a tocar

### Backend

#### 1. `infrastructure/services/admin_bootstrap.py` (NUEVO)
Una función pura sobre `Session`. Lectura única, escritura condicionada.

```python
def bootstrap_admins_from_env(db: Session) -> list[uuid.UUID]:
    """Promueve a admin a cada email de BOOTSTRAP_ADMIN_EMAILS que sea
    user vivo y aún no-admin. Idempotente. Devuelve la lista de ids
    recién promovidos (vacía si nada cambió).
    """
    # raw = os.getenv("BOOTSTRAP_ADMIN_EMAILS", "")
    # emails = [e.strip().lower() for e in raw.split(",") if e.strip()]
    # if not emails: logger.info("BOOTSTRAP_ADMIN_EMAILS vacío, skip"); return []
    # promoted = []
    # for email in emails:
    #     user = repo.get_by_email_alive(email)  # case-insensitive
    #     if user is None:
    #         logger.warning("bootstrap: email %s no matchea user vivo", email); continue
    #     if user.is_admin:
    #         continue  # ya es admin → noop
    #     user.is_admin = True
    #     promoted.append(user.id)
    #     logger.info("bootstrap: promovido %s a admin", email)
    # if promoted: db.commit()
    # return promoted
```

#### 2. `infrastructure/api/app_factory.py`
Agregar `lifespan` que abre una `Session` corta y llama `bootstrap_admins_from_env`. Excepciones se loguean pero no impiden el arranque (la app debe levantar igual).

#### 3. `infrastructure/repositories/admin_repository.py`
Cambiar `set_admin`:

```python
def set_admin(self, db, *, user_id, value, actor_id) -> SetAdminResult:
    # SELECT … FROM users WHERE id = :user_id FOR UPDATE
    user = db.execute(select(User).where(User.id == user_id).with_for_update()).scalar_one_or_none()
    if user is None or user.deleted_at is not None:
        return SetAdminResult.not_found()
    if user.is_admin == value:
        return SetAdminResult.noop(user)  # idempotente

    if value is False:
        # Contar otros admins vivos (excluyendo al target).
        count_others = db.execute(
            select(func.count()).select_from(User).where(
                User.is_admin.is_(True),
                User.deleted_at.is_(None),
                User.id != user_id,
            )
        ).scalar_one()
        if count_others == 0:
            return SetAdminResult.last_admin_violation()

    user.is_admin = value
    db.flush()
    return SetAdminResult.changed(user)
```

`SetAdminResult` es un dataclass simple con `kind: "ok"|"noop"|"not_found"|"last_admin"` y `user`. Devolver un sentinel es más limpio que multiple raises desde el repo.

#### 4. `infrastructure/api/routers/admin.py`
- Quitar el chequeo `admin.id == user_id and body.is_admin is False` (redundante con el nuevo invariante).
- Mapear `SetAdminResult.last_admin` → `HTTP 400` con mensaje claro ("No podés revocar al último administrador; promové a otro usuario antes de revocarlo").
- En el camino `kind == "changed"`, llamar `AuditRepository.add_activity(db, user_id=admin.id, event_type=event, metadata_json={"target_user_id": str(user.id), "target_email": user.email})` donde `event = ADMIN_ROLE_GRANTED if value else ADMIN_ROLE_REVOKED`. **No** en el caso `noop`.

#### 5. `infrastructure/db/models.py` (eventos)
No cambios de schema. Sólo agregar dos constantes nombradas en algún módulo accesible (`infrastructure/audit_events.py` o constants existentes):

```python
ADMIN_ROLE_GRANTED = "ADMIN_ROLE_GRANTED"
ADMIN_ROLE_REVOKED = "ADMIN_ROLE_REVOKED"
```

### Frontend

- `frontend/src/pages/Admin.tsx`: la rama que muestra error del toggle ya existe. Sólo agregar el mensaje cuando el backend devuelve 400 con `detail` específico ("último administrador") — se renderiza tal cual viene en `detail`. Verifico que `apiError` ya propaga `detail`; si no, una linea para hacerlo.
- `frontend/src/locales/{es,en}.json`: dado el feedback de i18n, agrego claves `admin.errors.lastAdmin` por si queremos sobrescribir el mensaje del backend (decisión: mostrar el del backend porque ya viene en español; el frontend traduce sólo si el `detail` no llega).

### Tests

#### Backend (pytest, ya hay infraestructura)
`tests/backend/test_admin_roles.py` (NUEVO o lo agrego al existente):
- `test_bootstrap_promotes_when_no_admins`: arranca con DB sin admins, env var apuntando a un user vivo → promueve, idempotente.
- `test_bootstrap_noop_when_admin_exists`: ya hay admin → no toca nada.
- `test_bootstrap_warns_on_missing_email_or_user`: env vacía o email inválido → log warning, no excepción.
- `test_set_admin_blocks_last_admin_revoke`: 1 admin vivo, `set_admin(value=False)` → `kind="last_admin"`.
- `test_set_admin_allows_revoke_if_other_admin_exists`: 2 admins → puedo revocar uno.
- `test_set_admin_writes_audit_event`: promover/revocar genera fila `ADMIN_ROLE_GRANTED/REVOKED`.

Si no hay infra pytest backend lista, los pongo como scripts bajo `scripts/test-admin-roles/*.sh` siguiendo el patrón de hardening anterior.

#### Playwright E2E
`tests/e2e/specs/14-admin-roles.spec.ts`:
- Login admin (existe fixture `authedApi`/admin auth).
- Crear user de prueba via DB seed (o via `/api/auth/signup` si existe), `PATCH` promote → 200, `user_activity_events` tiene fila `ADMIN_ROLE_GRANTED`.
- `PATCH` revoke → 200, evento `ADMIN_ROLE_REVOKED`.
- Crear segundo escenario: con solo el user de prueba como admin, intentar revocarlo → 400 con detail conteniendo "último".

### Docs

- `docs/ADMIN_RECOVERY.md` (NUEVO, ~50 líneas): 3 pasos para recuperar bootstrap (set env var → registrar/identificar usuario → restart). Linkeado desde `docs/DATABASE.md`.
- `.env.example`: agregar `BOOTSTRAP_ADMIN_EMAILS=` (vacío) con comentario.
- `CLAUDE.md`: sección "Decisiones de diseño vivas" ya menciona el admin único. Actualizo a "admin inicial vía `BOOTSTRAP_ADMIN_EMAILS`; la fila de Luciano ya está seedada y el invariante 'último admin' protege el resto".

## Concurrency model

- El `lifespan` corre **una vez por proceso** al arrancar. Con 2 procesos uvicorn y la env apuntando al mismo email, ambos intentan el UPDATE. El primero que toma el lock gana; el segundo ve `is_admin=true` en el chequeo previo y hace no-op. Cero corrupción.
- El PATCH usa `FOR UPDATE` sobre la fila target. Otra request concurrente que toque al mismo user espera el lock. El conteo de otros admins se hace en la misma transacción, así que el resultado es consistente.

## Migración

Ninguna nueva. No hay cambios de schema.

## Roll-out / smoke

1. `docker compose up --build` (Python deps no cambian; reload basta — pero bootstrap corre en startup, así que igual conviene rebuild para forzar nuevo proceso).
2. Login con cuenta actual de Luciano → entrar a `/admin` → sigue funcionando.
3. Probar promover a un usuario de prueba → ver evento en panel de actividad reciente.
4. Probar revocar al usuario de prueba → ok.
5. Intentar revocar a Luciano (auto): 400 "último admin".
6. Soft-delete dummy: probar bootstrap apagando temporalmente `is_admin` del único admin via SQL, setear `BOOTSTRAP_ADMIN_EMAILS`, restart → bootstrap promueve. (Hacer en dev DB descartable, NO en la del usuario.)

## Riesgos finales y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Bootstrap auto-promueve a un email atacante si la env se setea mal | Solo dispara con 0 admins. En estado normal nunca corre. |
| El `lifespan` hook falla y tira la app | Try/except envolvente; loguea exception y arranca igual. |
| `FOR UPDATE` causa deadlock con otra transacción | Sólo dos endpoints tocan `users` con escritura (PATCH role + bootstrap). Bootstrap es one-shot al startup. No hay loop. |
| Migrar a Redis para multi-worker rompería el bootstrap | El bootstrap no usa rate-limit. Independiente. |

## Orden de implementación sugerido (para TASKS)

1. `admin_bootstrap.py` + tests unit.
2. `app_factory.py` lifespan hook.
3. `admin_repository.set_admin` con invariante + `SetAdminResult`.
4. `admin.py` router: audit + mapping de errors.
5. `audit_events.py` constantes.
6. Playwright E2E 14.
7. Docs (`ADMIN_RECOVERY.md`, `.env.example`, `CLAUDE.md`).
8. Smoke manual + PR.
