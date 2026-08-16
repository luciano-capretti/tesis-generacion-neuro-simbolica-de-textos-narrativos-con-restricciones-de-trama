# Plan técnico — Cerrar el registro público para producción

## A. Gate del registro (backend, no destructivo)

- `src/core/config.py`: campo `public_registration_enabled: bool | None = None` (env
  `PUBLIC_REGISTRATION_ENABLED`) + property `registration_open` (default por entorno: dev abierto,
  prod cerrado).
- `src/core/errors.py`: `RegistrationClosedError(DomainError)` con `status_code = 403`.
- `src/api/routers/auth.py` (`register`): `if not settings.registration_open: raise RegistrationClosedError()`.
  La lógica de `AuthService.register` queda intacta (el script la reutiliza sin pasar por el gate).
- `.env.example`: documentar `PUBLIC_REGISTRATION_ENABLED`.

## B1. Provisión admin inicial por env var (arranque)

- `src/core/config.py`: `bootstrap_admin_password: str | None = None` (env `BOOTSTRAP_ADMIN_PASSWORD`).
- `src/domains/admin/admin_bootstrap.py`: si el email de `BOOTSTRAP_ADMIN_EMAILS` no existe y hay
  password configurada → crear la cuenta (`hash_password`) con `is_admin=True`; si no hay password,
  warning (comportamiento histórico). Idempotente. Sigue colgando del lifespan hook
  (`src/api/app_factory.py`).
- `.env.example`: documentar `BOOTSTRAP_ADMIN_PASSWORD`.

## B2. Script CLI para compañeros

- `tools/cli/manage_users.py` (argparse + `SessionLocal()`):
  - `create --email --name --password? --admin`: reutiliza `AuthService.register` (Argon2 + dedup +
    audit). Password autogenerada con `secrets.token_urlsafe` si no se pasa.
  - `reset-password --email --password?`: `hash_password` + `SessionRepository.delete_all_for_user`.
- `pyproject.toml`: per-file-ignore `E402` para `tools/cli/*.py` (bootstrap de sys.path antes de imports).

## C. Ocultar el registro en el frontend (no eliminar)

- `frontend/src/pages/Acceso.tsx`: `LoginForm` sin `SegmentedToggle` ni switch a registro; aviso de
  éxito unificado vía prop `notice` (sirve para "cuenta creada" y "contraseña cambiada"). `RegisterForm`
  y la ruta `/registro` quedan en el código.
- `frontend/src/components/layout/UserMenu.tsx`: sin link a `/registro` para deslogueado.

## D. Cambiar contraseña

**Backend**
- `src/domains/auth/schemas.py`: `ChangePasswordRequest`.
- `src/domains/auth/services/auth_service.py`: `change_password()` (verifica actual, rechaza repetir,
  `delete_all_for_user`, audita `PASSWORD_CHANGE`).
- `src/domains/auth/repositories/session_repository.py`: `delete_all_for_user`.
- `src/api/routers/auth.py`: `POST /api/auth/change-password` (`CurrentUser`) + `delete_cookie`.

**Frontend**
- `frontend/src/schemas/auth.ts`: `changePasswordSchema`.
- `frontend/src/lib/api.legacy.ts`: `postAuthChangePassword`.
- `frontend/src/api/mutations/auth.ts`: `useChangePassword` (limpia cache, redirige a `/login`).
- `frontend/src/pages/CambiarContrasena.tsx`: pantalla nueva (bajo `RequireAuth` + `AppLayout`).
- `frontend/src/App.tsx` + `routes.ts`: ruta `/cuenta/contrasena`.
- `frontend/src/components/layout/UserMenu.tsx`: item "Cambiar contraseña".
- `frontend/src/locales/{es,en}.json`: claves `auth.changePassword*`, errores y `nav.changePassword`.

## Verificación

- `python -m pytest tests/unit -m "not slow"` (incluye 403 de registro cerrado + 4 de change-password).
- `ruff check` + `ruff format --check` sobre archivos tocados; `mypy` en `src/core` y `src/domains/auth`.
- `cd frontend && npx tsc --noEmit`.
- Smoke del CLI: `create --admin` + verificación en DB + cleanup.
