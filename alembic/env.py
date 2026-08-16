from sqlalchemy import engine_from_config, pool

from alembic import context
from src.core.config import settings
from src.core.db import models  # noqa: F401
from src.core.db.base import Base
from src.core.logging import setup_logging

config = context.config
# Usamos el logging unificado del proyecto (formato [fecha][hora] + colores) en
# vez del fileConfig de alembic.ini, para que las líneas de migración salgan con
# el mismo estilo que el resto de la app.
setup_logging()

target_metadata = Base.metadata


def get_url() -> str:
    # Si el caller seteo `sqlalchemy.url` explicito en la Config (ej. tests
    # apuntando a una DB ephemeral), respetarlo. Sino caer al default de
    # settings.database_url (modo CLI / prod).
    override = config.get_main_option("sqlalchemy.url")
    if override:
        return override
    return settings.database_url


def run_migrations_offline() -> None:
    url = get_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    configuration = config.get_section(config.config_ini_section) or {}
    configuration["sqlalchemy.url"] = get_url()
    connectable = engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
