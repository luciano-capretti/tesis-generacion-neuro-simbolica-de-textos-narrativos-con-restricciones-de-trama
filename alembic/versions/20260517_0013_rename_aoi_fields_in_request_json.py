"""rename aoi_names/strategy/aois en request_json (CO-1)

Revision ID: 20260517_0013
Revises: 20260516_0012
Create Date: 2026-05-17

Renombra 3 keys en `request_json` de `story_generations` y `story_jobs`:

- `aoi_names`  -> `plot_schema_aois`   (modes 1/2: plot schema generation)
- `strategy`   -> `plot_schema_strategy` (modes 1/2: schema-build strategy)
- `aois`       -> `interleaving_aois`  (modes 3/4: interleaving comparison)

`interleaving_strategy` queda igual (ya estaba bien nombrado).

Motivacion: los nombres viejos eran ambiguos. Un payload con `aoi_names: [...]`
y `mode: 3` era valido por schema pero se ignoraba silenciosamente (mode 3 mira
`aois`). El rename hace que el field name revele a que pipeline pertenece.

Idempotente: usa `WHERE request_json ? 'old_key'` y `jsonb - old_key || jsonb_build_object(...)`.
Reversible: el downgrade hace el rename inverso.

Solo se toca `request_json`. Los campos de respuesta (`response_json`,
`comparison_payload`, `result_json`) que tienen `interleaving_strategy`
embedido en candidates/winners no requieren cambio porque ese field no se
renombra.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260517_0013"
down_revision: str | None = "20260516_0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


_RENAMES = [
    ("aoi_names", "plot_schema_aois"),
    ("strategy", "plot_schema_strategy"),
    ("aois", "interleaving_aois"),
]


def _rename_key_sql(table: str, old: str, new: str) -> str:
    # Idempotente: solo migra rows que tengan la key vieja y NO tengan la nueva.
    # Esto evita pisar datos si por alguna razon ya esta migrado.
    return f"""
        UPDATE {table}
        SET request_json = (request_json - '{old}') || jsonb_build_object('{new}', request_json -> '{old}')
        WHERE request_json ? '{old}' AND NOT (request_json ? '{new}');
    """


def upgrade() -> None:
    for table in ("story_generations", "story_jobs"):
        for old, new in _RENAMES:
            op.execute(_rename_key_sql(table, old, new))


def downgrade() -> None:
    # Rename inverso. Mismo patron idempotente.
    for table in ("story_generations", "story_jobs"):
        for old, new in _RENAMES:
            op.execute(_rename_key_sql(table, new, old))
