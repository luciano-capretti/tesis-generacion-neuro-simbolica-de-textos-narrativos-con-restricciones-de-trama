"""story_jobs para generacion asincrona con polling

Revision ID: 20260422_0006
Revises: 20260422_0005
Create Date: 2026-04-22

Tabla que representa una "corrida en curso" de generacion de cuento. El
endpoint `POST /api/story/jobs` inserta una fila con `status='queued'` y
devuelve el id; el background task actualiza `status` a `running`, luego a
`completed` o `failed`. El front polea `GET /api/story/jobs/{id}`.

Esto permite que los workers HTTP se liberen inmediatamente mientras la
llamada a OpenAI (minutos) corre en el threadpool de FastAPI.

Idx parcial en `(user_id, status)` sobre jobs en progreso para poder
detectar "jobs colgados" al reiniciar el proceso (futuro reaper).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID

from alembic import op

revision: str = "20260422_0006"
down_revision: str | None = "20260422_0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "story_jobs",
        sa.Column(
            "id",
            UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "status",
            sa.String(length=16),
            nullable=False,
            server_default=sa.text("'queued'"),
        ),
        sa.Column("source", sa.String(length=16), nullable=True),
        sa.Column("request_json", JSONB, nullable=False),
        sa.Column("result_json", JSONB, nullable=True),
        sa.Column(
            "generation_id",
            UUID(as_uuid=True),
            sa.ForeignKey("story_generations.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("error_status", sa.Integer, nullable=True),
        sa.Column("error_message", sa.Text, nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_story_jobs_created_at", "story_jobs", ["created_at"])
    op.create_index(
        "ix_story_jobs_user_inprogress",
        "story_jobs",
        ["user_id", "status"],
        postgresql_where=sa.text("status IN ('queued','running')"),
    )


def downgrade() -> None:
    op.drop_index("ix_story_jobs_user_inprogress", table_name="story_jobs")
    op.drop_index("ix_story_jobs_created_at", table_name="story_jobs")
    op.drop_table("story_jobs")
