"""DROP legacy pair_evaluations.scores_a / scores_b

Revision ID: 20260518_0028
Revises: 20260518_0027
Create Date: 2026-05-18

PR-NORM1 / paso 3 de 3: una vez integrado pair_dimension_scores en el
codigo (repos + service), las cols JSONB scores_a/scores_b dejan de ser
fuente de verdad y se DROPean.

Downgrade re-agrega las cols como NULL JSONB (sin reconstruir data —
usar backups/db-pre-normalization-2026-05-17.sql si se necesita restaurar).
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260518_0028"
down_revision: str | None = "20260518_0027"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("ALTER TABLE pair_evaluations DROP COLUMN IF EXISTS scores_a")
    op.execute("ALTER TABLE pair_evaluations DROP COLUMN IF EXISTS scores_b")


def downgrade() -> None:
    op.execute("ALTER TABLE pair_evaluations ADD COLUMN scores_a JSONB")
    op.execute("ALTER TABLE pair_evaluations ADD COLUMN scores_b JSONB")
