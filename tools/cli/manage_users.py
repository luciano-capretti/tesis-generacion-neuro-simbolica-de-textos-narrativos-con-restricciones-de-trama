"""Alta y reset de cuentas desde la línea de comandos.

Pensado para producción, donde el registro público está cerrado: las cuentas
de los compañeros se crean por acá en vez de por self-service. Reutiliza la
misma lógica que el endpoint (`AuthService.register` → hash Argon2 + dedup +
auditoría), así que las cuentas creadas son indistinguibles de las registradas.

Uso (dev, dentro del contenedor):
    docker compose exec web python -m tools.cli.manage_users create \
        --email ana@empresa.com --name "Ana"
    docker compose exec web python -m tools.cli.manage_users reset-password \
        --email ana@empresa.com

Uso (prod en Railway, contenedor efímero contra la DB productiva):
    railway run python -m tools.cli.manage_users create --email ana@empresa.com --name "Ana"

Si no se pasa `--password`, se genera una temporal robusta y se imprime para
pasársela a la persona (que luego la cambia desde la app).
"""

from __future__ import annotations

import argparse
import os
import secrets
import sys

# Repo root al path para que `from src...` funcione corriendo el script directo
# (sin depender de PYTHONPATH). Equivalente a correrlo como `python -m`.
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from dotenv import load_dotenv

load_dotenv()

from src.core.db.session import SessionLocal
from src.core.errors import UserAlreadyExistsError
from src.core.security.passwords import hash_password
from src.domains.auth.repositories.session_repository import SessionRepository
from src.domains.auth.repositories.user_repository import UserRepository
from src.domains.auth.services.auth_service import AuthService

# ──────────────────────────────────────────────────────────────────────────────
# CLI · alta/reset de usuarios
# ──────────────────────────────────────────────────────────────────────────────

_TEMP_PASSWORD_BYTES = 12  # ~16 chars URL-safe; supera el mínimo de 8.


def _generate_password() -> str:
    return secrets.token_urlsafe(_TEMP_PASSWORD_BYTES)


def _normalize(email: str) -> str:
    return email.strip().lower()


def cmd_create(args: argparse.Namespace) -> int:
    email = _normalize(args.email)
    password = args.password or _generate_password()
    generated = args.password is None

    auth = AuthService()
    with SessionLocal() as db:
        try:
            auth.register(db, email=email, password=password, display_name=args.name)
        except UserAlreadyExistsError:
            print(f"ERROR: ya existe una cuenta con el email {email}.", file=sys.stderr)
            print("       Usá `reset-password` si querés cambiarle la contraseña.", file=sys.stderr)
            return 1

        if args.admin:
            user = UserRepository().get_by_email(db, email)
            if user is not None:
                user.is_admin = True
                db.commit()

    print(f"OK: cuenta creada para {email}{' (admin)' if args.admin else ''}.")
    if generated:
        print(f"    Contraseña temporal: {password}")
        print("    Pasásela a la persona; la cambia desde la app (menú → Cambiar contraseña).")
    return 0


def cmd_reset_password(args: argparse.Namespace) -> int:
    email = _normalize(args.email)
    password = args.password or _generate_password()
    generated = args.password is None

    with SessionLocal() as db:
        users = UserRepository()
        user = users.get_by_email(db, email)
        if user is None:
            print(f"ERROR: no existe una cuenta viva con el email {email}.", file=sys.stderr)
            return 1
        user.password_hash = hash_password(password)
        # Revoca sesiones activas: la contraseña vieja deja de servir en todos lados.
        SessionRepository().delete_all_for_user(db, user.id)
        db.commit()

    print(f"OK: contraseña reseteada para {email}. Sesiones activas revocadas.")
    if generated:
        print(f"    Nueva contraseña temporal: {password}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)

    p_create = sub.add_parser("create", help="Crea una cuenta nueva.")
    p_create.add_argument("--email", required=True, help="Email de la cuenta.")
    p_create.add_argument("--name", default=None, help="Nombre para mostrar (opcional).")
    p_create.add_argument(
        "--password",
        default=None,
        help="Contraseña inicial. Si se omite, se genera una temporal y se imprime.",
    )
    p_create.add_argument("--admin", action="store_true", help="Marca la cuenta como admin.")
    p_create.set_defaults(func=cmd_create)

    p_reset = sub.add_parser("reset-password", help="Resetea la contraseña de una cuenta existente.")
    p_reset.add_argument("--email", required=True, help="Email de la cuenta.")
    p_reset.add_argument(
        "--password",
        default=None,
        help="Nueva contraseña. Si se omite, se genera una temporal y se imprime.",
    )
    p_reset.set_defaults(func=cmd_reset_password)

    return parser


def main() -> int:
    args = build_parser().parse_args()
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
