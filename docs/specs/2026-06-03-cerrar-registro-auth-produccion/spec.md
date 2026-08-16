# Spec — Cerrar el registro público para producción

**Fecha (SPECIFY):** 2026-06-03
**Rama:** `feat/cerrar-registro-auth-produccion`
**Estado:** implementado

## Problema / motivación

La app sale a producción en pocos días. Hoy el registro es **abierto**: cualquiera entra a
`/registro` → `POST /api/auth/register` y se crea una cuenta, pudiendo "merodear" la app. Para
producción necesitamos que **nadie externo** pueda crearse una cuenta, manteniendo el acceso del
dueño y permitiéndole dar de alta a sus compañeros con sus mails.

## Objetivos

1. Cerrar el alta self-service en producción **sin eliminar** el código de registro (reversible).
2. Que el dueño (`lucho.capretti@gmail.com`, admin por `BOOTSTRAP_ADMIN_EMAILS`) siga entrando.
3. Poder dar de alta cuentas para los compañeros.
4. Permitir que cada usuario cambie su contraseña (necesario para las temporales que reparte el dueño).

## No-objetivos

- OAuth, magic links, 2FA, "olvidé mi contraseña" por email.
- Borrar el flujo de registro o sus pantallas.

## Decisiones (acordadas con el usuario)

- **Registro cerrado por config, no eliminado.** Env var `PUBLIC_REGISTRATION_ENABLED`; por defecto
  abierto en development y cerrado en production. El endpoint sigue existiendo y responde 403 cuando
  está cerrado.
- **Provisión de cuentas por dos vías complementarias:**
  - **Cuenta admin inicial:** por env var en el arranque. El bootstrap existente, además de promover,
    **crea** la cuenta si no existe usando `BOOTSTRAP_ADMIN_PASSWORD` (caso "primer deploy, DB vacía").
  - **Compañeros:** por script CLI (`tools/cli/manage_users.py`), corrido con `railway run` en prod.
- **Signup oculto en la UI:** se quita el tab "Crear cuenta" del login y el link a `/registro` del
  menú. La ruta y el `RegisterForm` quedan en el código (reversible), pero `/registro` se **gatea**
  contra `registration_open` (vía `GET /api/auth/registration`): cuando el alta está cerrada
  (producción) redirige a `/login`. En development sigue accesible (dev/tests sin fricción).
- **Cambiar contraseña:** endpoint + pantalla nuevos; al cambiarla se revocan las sesiones.

## Criterios de aceptación

- [x] Con `PUBLIC_REGISTRATION_ENABLED=false` (o `ENVIRONMENT=production`), `POST /api/auth/register` → **403**.
- [x] En development el registro sigue abierto (tests y dev sin fricción).
- [x] Con la DB vacía y `BOOTSTRAP_ADMIN_EMAILS` + `BOOTSTRAP_ADMIN_PASSWORD`, el arranque crea la
      cuenta admin y permite login; reiniciar no duplica (idempotente).
- [x] `python -m tools.cli.manage_users create --email ... --name ...` crea la cuenta e imprime una
      contraseña temporal; `reset-password` la resetea y revoca sesiones.
- [x] La pantalla de login no ofrece "Crear cuenta"; el menú de deslogueado no linkea a `/registro`.
- [x] Con el alta cerrada, entrar a `/registro` por URL directa redirige a `/login` (no muestra el form);
      con el alta abierta (dev) el form se muestra normal.
- [x] Logueado, desde el menú de usuario → "Cambiar contraseña": contraseña actual incorrecta → error;
      correcta + nueva válida → éxito, sesión revocada y re-login con la nueva.
- [x] Tests, ruff, mypy strict (canarios) y `tsc` en verde.

## Contexto de despliegue (Railway)

La DB productiva arranca **vacía**: las migraciones crean tablas pero no hay cuentas, ni la del dueño.
Con el registro cerrado tampoco hay autoregistro, por eso la cuenta admin inicial se provisiona por
env var. Los one-off commands se corren con `railway run` (no hay `docker exec` en Railway).
