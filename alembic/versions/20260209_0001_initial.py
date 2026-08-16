"""initial schema

Revision ID: 20260209_0001
Revises:
Create Date: 2026-02-09

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20260209_0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("display_name", sa.String(length=200), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("user_agent", sa.Text(), nullable=True),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_sessions_user_id", "sessions", ["user_id"], unique=False)
    op.create_index("ix_sessions_token_hash", "sessions", ["token_hash"], unique=True)

    op.create_table(
        "story_generations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("run_id", sa.String(length=220), nullable=False),
        sa.Column("request_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("response_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("story_text", sa.Text(), nullable=True),
        sa.Column("plot_schema_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("artifact_paths_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("persisted_to_disk", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("persist_error", sa.Text(), nullable=True),
        sa.Column("mode_id", sa.String(length=32), nullable=True),
        sa.Column("generation_model", sa.String(length=120), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_story_generations_user_id", "story_generations", ["user_id"], unique=False)
    op.create_index("ix_story_generations_run_id", "story_generations", ["run_id"], unique=True)
    op.create_index("ix_story_generations_created_at", "story_generations", ["created_at"], unique=False)

    op.create_table(
        "story_documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_generation_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("run_id", sa.String(length=220), nullable=False),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("body_plain", sa.Text(), nullable=True),
        sa.Column(
            "body_editor_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("body_aux_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("editor_schema_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["source_generation_id"], ["story_generations.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_story_documents_user_id", "story_documents", ["user_id"], unique=False)
    op.create_index("ix_story_documents_run_id", "story_documents", ["run_id"], unique=False)

    op.create_table(
        "story_revisions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("story_document_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("parent_revision_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("author_kind", sa.String(length=16), nullable=False),
        sa.Column("snapshot_plain", sa.Text(), nullable=True),
        sa.Column("snapshot_editor_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("change_summary_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["story_document_id"], ["story_documents.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["parent_revision_id"], ["story_revisions.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_story_revisions_story_document_id", "story_revisions", ["story_document_id"], unique=False)

    op.create_table(
        "story_annotations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("story_document_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("revision_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("anchor_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("comment_text", sa.Text(), nullable=True),
        sa.Column("style_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("is_resolved", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["story_document_id"], ["story_documents.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["revision_id"], ["story_revisions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index(
        "ix_story_annotations_story_document_id",
        "story_annotations",
        ["story_document_id"],
        unique=False,
    )

    op.create_table(
        "llm_text_suggestions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("story_document_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("target_anchor_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("original_text", sa.Text(), nullable=True),
        sa.Column("proposed_text", sa.Text(), nullable=True),
        sa.Column("rationale", sa.Text(), nullable=True),
        sa.Column("model", sa.String(length=120), nullable=True),
        sa.Column("request_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("response_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resolved_revision_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.ForeignKeyConstraint(["story_document_id"], ["story_documents.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["resolved_revision_id"], ["story_revisions.id"], ondelete="SET NULL"),
    )
    op.create_index(
        "ix_llm_text_suggestions_story_document_id",
        "llm_text_suggestions",
        ["story_document_id"],
        unique=False,
    )

    op.create_table(
        "human_evaluation_records",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("run_id", sa.String(length=220), nullable=True),
        sa.Column("payload_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("saved_path", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index(
        "ix_human_evaluation_records_user_id",
        "human_evaluation_records",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "ix_human_evaluation_records_run_id",
        "human_evaluation_records",
        ["run_id"],
        unique=False,
    )

    op.create_table(
        "user_activity_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("event_type", sa.String(length=64), nullable=False),
        sa.Column("metadata_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_user_activity_events_user_id", "user_activity_events", ["user_id"], unique=False)
    op.create_index(
        "ix_user_activity_events_event_type",
        "user_activity_events",
        ["event_type"],
        unique=False,
    )
    op.create_index(
        "ix_user_activity_events_created_at",
        "user_activity_events",
        ["created_at"],
        unique=False,
    )

    op.create_table(
        "api_request_audit",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("method", sa.String(length=16), nullable=False),
        sa.Column("path", sa.String(length=512), nullable=False),
        sa.Column("query_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("body_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("status_code", sa.Integer(), nullable=False),
        sa.Column("duration_ms", sa.Integer(), nullable=True),
        sa.Column("client_ip", sa.String(length=64), nullable=True),
        sa.Column("request_id", sa.String(length=64), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_api_request_audit_user_id", "api_request_audit", ["user_id"], unique=False)
    op.create_index("ix_api_request_audit_created_at", "api_request_audit", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_table("api_request_audit")
    op.drop_table("user_activity_events")
    op.drop_table("human_evaluation_records")
    op.drop_table("llm_text_suggestions")
    op.drop_table("story_annotations")
    op.drop_table("story_revisions")
    op.drop_table("story_documents")
    op.drop_table("story_generations")
    op.drop_table("sessions")
    op.drop_table("users")
