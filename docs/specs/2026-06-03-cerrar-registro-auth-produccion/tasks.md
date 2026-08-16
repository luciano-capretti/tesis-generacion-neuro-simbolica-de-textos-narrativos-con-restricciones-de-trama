# Tasks — Cerrar el registro público para producción

## A. Gate del registro
- [x] `config.py`: `public_registration_enabled` + property `registration_open`.
- [x] `errors.py`: `RegistrationClosedError` (403).
- [x] `routers/auth.py`: gate en `register`.
- [x] `.env.example`: doc `PUBLIC_REGISTRATION_ENABLED`.
- [x] Test: registro cerrado → 403 (`tests/unit/auth/test_register.py`).

## B1. Provisión admin por env var
- [x] `config.py`: `bootstrap_admin_password`.
- [x] `admin_bootstrap.py`: crear-si-falta + promover (idempotente).
- [x] `.env.example`: doc `BOOTSTRAP_ADMIN_PASSWORD`.

## B2. Script CLI
- [x] `tools/cli/manage_users.py`: `create` y `reset-password`.
- [x] `SessionRepository.delete_all_for_user`.
- [x] `pyproject.toml`: per-file-ignore E402 para `tools/cli/*.py`.
- [x] Smoke test del CLI (create admin + verify + cleanup).

## C. Ocultar signup
- [x] `Acceso.tsx`: login sin toggle; prop `notice` unificada.
- [x] `UserMenu.tsx`: sin link a `/registro` para deslogueado.
- [x] `GET /api/auth/registration` (`{open: bool}`) + `useRegistrationStatus`; `/registro` redirige a
      `/login` cuando el alta está cerrada. Test del endpoint en `test_register.py`.

## D. Cambiar contraseña
- [x] Backend: schema, `change_password`, endpoint, revocación de sesiones.
- [x] Frontend: schema zod, `postAuthChangePassword`, `useChangePassword`, página, ruta, link en menú.
- [x] i18n es/en.
- [x] Tests de change-password (happy path, current incorrecta → 401, repetida → 409, sin auth → 401).

## Verificación final
- [x] 593 tests `not slow` en verde.
- [x] ruff + mypy strict (canarios) OK.
- [x] `tsc --noEmit` OK; auditor i18n sin claves faltantes.
