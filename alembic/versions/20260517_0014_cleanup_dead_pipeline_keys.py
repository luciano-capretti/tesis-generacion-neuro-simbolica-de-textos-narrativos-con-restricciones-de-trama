"""cleanup dead pipeline keys segun mode_id (CO-1 cierre)

Revision ID: 20260517_0014
Revises: 20260517_0013
Create Date: 2026-05-17

Limpia keys del pipeline no usado en `request_json` segun el `mode_id` del row:

- mode in (0, 1, 2) -> drop `interleaving_aois`, `interleaving_strategy`
- mode in (3, 4)    -> drop `plot_schema_aois`, `plot_schema_strategy`
- mode NULL         -> no-op (legacy clients sin mode)

Motivacion: el FE legacy hacia dual-write (mandaba `aoi_names` Y `aois` para
mode 3/4). La migration 0013 renombro ambos sets, dejando 58/58 rows con
`plot_schema_aois` Y `interleaving_aois` simultaneamente. Esto convive con
el contrato viejo pero rompe el validator XOR que CO-1 introduce para
endurecer el invariant "cada pipeline tiene su unico field" (PR #34 review).

Sin esta limpieza, re-runs desde /mis-generaciones de rows pre-rename
fallarian con 422.

Idempotente: drop con `jsonb - 'key'` que no falla si la key no existe.
Downgrade: no-op (no se puede recuperar info que se dropea sin guardarla
en otra columna; aceptable porque la info eliminada es dead-write).
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260517_0014"
down_revision: str | None = "20260517_0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


_DEAD_KEYS_FOR_PLOT_SCHEMA_MODES = ("interleaving_aois", "interleaving_strategy")
_DEAD_KEYS_FOR_INTERLEAVING_MODES = ("plot_schema_aois", "plot_schema_strategy")


def _cleanup_sql(table: str, mode_ids: tuple[str, ...], dead_keys: tuple[str, ...]) -> str:
    # Concatena `jsonb - 'k1' - 'k2' ...` para dropear las dead keys en una sola pasada.
    drops = " ".join(f"- '{k}'" for k in dead_keys)
    mode_list = ", ".join(f"'{m}'" for m in mode_ids)
    return f"""
        UPDATE {table}
        SET request_json = request_json {drops}
        WHERE request_json->>'mode' IN ({mode_list});
    """


def upgrade() -> None:
    for table in ("story_generations", "story_jobs"):
        op.execute(
            _cleanup_sql(
                table,
                mode_ids=("0", "1", "2"),
                dead_keys=_DEAD_KEYS_FOR_PLOT_SCHEMA_MODES,
            )
        )
        op.execute(
            _cleanup_sql(
                table,
                mode_ids=("3", "4"),
                dead_keys=_DEAD_KEYS_FOR_INTERLEAVING_MODES,
            )
        )


def downgrade() -> None:
    # No-op: la info dropeada era dead-write (el codigo nunca la consumio).
    # No la guardamos en ningun lado, asi que no se puede restaurar.
    pass
