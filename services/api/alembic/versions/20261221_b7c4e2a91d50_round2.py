"""round 2: media tags + cloudinary, offers, private trips, brochure fields, testimonial photos, suppliers,
tasks, idempotency (PLAN.md section 15, R24-R32)

Revision ID: b7c4e2a91d50
Revises: 878d1944a320
Create Date: 2026-12-21 20:00:00

Also seeds the new `tasks` and `suppliers` modules and their role permissions (Dockerfile only runs
`alembic upgrade head` on deploy; seeds are run manually), without touching existing permission rows.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "b7c4e2a91d50"
down_revision: Union[str, None] = "878d1944a320"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ACTIONS = ("list", "view", "create", "update", "delete", "export", "publish", "assign")
NEW_MODULES = [  # key, name, group, sort_order, supports_scope
    ("tasks", "Tasks & Reminders", "CRM", 4, True),
    ("suppliers", "Suppliers", "CRM", 5, False),
]
# role name -> {module: (actions, scope)}; mirrors seeds/base.py and docs/rbac.md
NEW_PERMISSIONS = {
    "Admin": {"tasks": (ACTIONS, "all"), "suppliers": (ACTIONS, "all")},
    "Sales Executive": {"tasks": (("list", "view", "create", "update", "delete"), "own"),
                        "suppliers": (("list", "view", "create", "update"), "all")},
    "Content Editor": {"tasks": (("list", "view", "create", "update", "delete"), "own")},
}


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_by", sa.BigInteger(), nullable=True),
        sa.Column("updated_by", sa.BigInteger(), nullable=True),
    ]


def _add_columns() -> None:
    op.add_column("media", sa.Column("tag", sa.String(length=40), nullable=True))
    op.add_column("media", sa.Column("provider", sa.String(length=20), server_default="local", nullable=False))
    op.add_column("media", sa.Column("original_name", sa.String(length=255), nullable=True))
    op.add_column("media", sa.Column("resource_type", sa.String(length=10), nullable=True))
    op.create_index(op.f("ix_media_tag"), "media", ["tag"], unique=False)

    op.add_column("package", sa.Column("offer_label", sa.String(length=80), nullable=True))
    op.add_column("package", sa.Column("offer_starts_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("package", sa.Column("offer_ends_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("package", sa.Column("visibility", sa.String(length=10), server_default="public", nullable=False))
    op.add_column("package", sa.Column("brochure_mode", sa.String(length=10), server_default="generated", nullable=False))
    op.add_column("package", sa.Column("brochure_url", sa.String(length=800), nullable=True))
    op.add_column("package", sa.Column("brochure_tagline", sa.String(length=40), nullable=True))
    op.add_column("package", sa.Column("departure_cities", postgresql.ARRAY(sa.String(length=80)), server_default="{}", nullable=False))
    op.add_column("package", sa.Column("brochure_inclusions", postgresql.ARRAY(sa.String(length=20)), server_default="{}", nullable=False))
    op.create_index(op.f("ix_package_visibility"), "package", ["visibility"], unique=False)

    op.add_column("testimonial", sa.Column("photos", postgresql.ARRAY(sa.String(length=800)), server_default="{}", nullable=False))
    op.add_column("testimonial", sa.Column("package_id", sa.BigInteger(), nullable=True))
    op.add_column("testimonial", sa.Column("destination_id", sa.BigInteger(), nullable=True))
    op.add_column("testimonial", sa.Column("travel_month", sa.String(length=20), nullable=True))
    op.create_index(op.f("ix_testimonial_package_id"), "testimonial", ["package_id"], unique=False)
    op.create_index(op.f("ix_testimonial_destination_id"), "testimonial", ["destination_id"], unique=False)
    op.create_foreign_key(op.f("fk_testimonial_package_id_package"), "testimonial", "package", ["package_id"], ["id"], ondelete="SET NULL")
    op.create_foreign_key(op.f("fk_testimonial_destination_id_destination"), "testimonial", "destination",
                          ["destination_id"], ["id"], ondelete="SET NULL")

    op.add_column("lead", sa.Column("customer_type", sa.String(length=5), server_default="b2c", nullable=False))
    op.add_column("lead", sa.Column("idempotency_key", sa.String(length=100), nullable=True))
    op.create_unique_constraint(op.f("uq_lead_idempotency_key"), "lead", ["idempotency_key"])

    op.add_column("quote", sa.Column("cost_override_paise", sa.BigInteger(), nullable=True))


def _create_tables() -> None:
    op.create_table(
        "supplier",
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("type", sa.String(length=20), nullable=False),
        sa.Column("destinations", postgresql.ARRAY(sa.String(length=120)), server_default="{}", nullable=False),
        sa.Column("contact_name", sa.String(length=150), nullable=True),
        sa.Column("phone", sa.String(length=20), nullable=True),
        sa.Column("whatsapp", sa.String(length=20), nullable=True),
        sa.Column("email", sa.String(length=254), nullable=True),
        sa.Column("gstin", sa.String(length=15), nullable=True),
        sa.Column("payment_terms", sa.String(length=300), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("rating", sa.SmallInteger(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_supplier")),
    )
    op.create_index(op.f("ix_supplier_name"), "supplier", ["name"], unique=False)
    op.create_index(op.f("ix_supplier_type"), "supplier", ["type"], unique=False)

    op.create_table(
        "supplier_quote",
        sa.Column("lead_id", sa.BigInteger(), nullable=False),
        sa.Column("supplier_id", sa.BigInteger(), nullable=False),
        sa.Column("service", sa.String(length=120), nullable=False),
        sa.Column("status", sa.String(length=12), nullable=False),
        sa.Column("currency", sa.String(length=3), server_default="INR", nullable=False),
        sa.Column("amount_minor", sa.BigInteger(), nullable=True),
        sa.Column("fx_rate", sa.Numeric(precision=14, scale=6), server_default="1", nullable=False),
        sa.Column("cost_inr_paise", sa.BigInteger(), nullable=True),
        sa.Column("valid_until", sa.Date(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("attachment_url", sa.String(length=800), nullable=True),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
        sa.ForeignKeyConstraint(["lead_id"], ["lead.id"], name=op.f("fk_supplier_quote_lead_id_lead"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["supplier_id"], ["supplier.id"], name=op.f("fk_supplier_quote_supplier_id_supplier")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_supplier_quote")),
    )
    op.create_index(op.f("ix_supplier_quote_lead_id"), "supplier_quote", ["lead_id"], unique=False)
    op.create_index(op.f("ix_supplier_quote_supplier_id"), "supplier_quote", ["supplier_id"], unique=False)
    op.create_index(op.f("ix_supplier_quote_status"), "supplier_quote", ["status"], unique=False)

    op.create_table(
        "task",
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("lead_id", sa.BigInteger(), nullable=True),
        sa.Column("assigned_to", sa.BigInteger(), nullable=False),
        sa.Column("done_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
        sa.ForeignKeyConstraint(["lead_id"], ["lead.id"], name=op.f("fk_task_lead_id_lead"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["assigned_to"], ["app_user.id"], name=op.f("fk_task_assigned_to_app_user")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_task")),
    )
    for col in ("due_at", "lead_id", "assigned_to", "done_at"):
        op.create_index(op.f(f"ix_task_{col}"), "task", [col], unique=False)

    op.create_table(
        "idempotency_record",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("scope", sa.String(length=80), nullable=False),
        sa.Column("key", sa.String(length=100), nullable=False),
        sa.Column("entity_id", sa.BigInteger(), nullable=True),
        sa.Column("status_code", sa.Integer(), nullable=False),
        sa.Column("response", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_idempotency_record")),
        sa.UniqueConstraint("user_id", "scope", "key", name="uq_idempotency_record_user_scope_key"),
    )
    op.create_index(op.f("ix_idempotency_record_entity_id"), "idempotency_record", ["entity_id"], unique=False)
    op.create_index(op.f("ix_idempotency_record_created_at"), "idempotency_record", ["created_at"], unique=False)


def _seed_permissions() -> None:
    for key, name, group, order, scope in NEW_MODULES:
        op.execute(sa.text(
            'INSERT INTO module (key, name, "group", sort_order, supports_scope) '
            "SELECT :key, :name, :grp, :ord, :scope WHERE NOT EXISTS (SELECT 1 FROM module WHERE key = :key)"
        ).bindparams(key=key, name=name, grp=group, ord=order, scope=scope))
    for role, perms in NEW_PERMISSIONS.items():
        for module, (actions, scope) in perms.items():
            flags = {f"can_{a}": a in actions for a in ACTIONS}
            cols = ", ".join(flags)
            vals = ", ".join(f":{c}" for c in flags)
            op.execute(sa.text(
                f"INSERT INTO role_permission (role_id, module_id, scope, {cols}) "
                f"SELECT r.id, m.id, :scope, {vals} FROM role r, module m "
                "WHERE r.name = :role AND m.key = :module AND NOT EXISTS "
                "(SELECT 1 FROM role_permission rp WHERE rp.role_id = r.id AND rp.module_id = m.id)"
            ).bindparams(scope=scope, role=role, module=module, **flags))
    op.execute("UPDATE app_user SET perm_version = perm_version + 1")  # clients refetch their permission map


def upgrade() -> None:
    _add_columns()
    _create_tables()
    _seed_permissions()


def downgrade() -> None:
    op.execute("DELETE FROM role_permission WHERE module_id IN (SELECT id FROM module WHERE key IN ('tasks', 'suppliers'))")
    op.execute("DELETE FROM module WHERE key IN ('tasks', 'suppliers')")

    op.drop_index(op.f("ix_idempotency_record_created_at"), table_name="idempotency_record")
    op.drop_index(op.f("ix_idempotency_record_entity_id"), table_name="idempotency_record")
    op.drop_table("idempotency_record")
    for col in ("done_at", "assigned_to", "lead_id", "due_at"):
        op.drop_index(op.f(f"ix_task_{col}"), table_name="task")
    op.drop_table("task")
    for name in ("status", "supplier_id", "lead_id"):
        op.drop_index(op.f(f"ix_supplier_quote_{name}"), table_name="supplier_quote")
    op.drop_table("supplier_quote")
    op.drop_index(op.f("ix_supplier_type"), table_name="supplier")
    op.drop_index(op.f("ix_supplier_name"), table_name="supplier")
    op.drop_table("supplier")

    op.drop_column("quote", "cost_override_paise")
    op.drop_constraint(op.f("uq_lead_idempotency_key"), "lead", type_="unique")
    op.drop_column("lead", "idempotency_key")
    op.drop_column("lead", "customer_type")

    op.drop_constraint(op.f("fk_testimonial_destination_id_destination"), "testimonial", type_="foreignkey")
    op.drop_constraint(op.f("fk_testimonial_package_id_package"), "testimonial", type_="foreignkey")
    op.drop_index(op.f("ix_testimonial_destination_id"), table_name="testimonial")
    op.drop_index(op.f("ix_testimonial_package_id"), table_name="testimonial")
    for col in ("travel_month", "destination_id", "package_id", "photos"):
        op.drop_column("testimonial", col)

    op.drop_index(op.f("ix_package_visibility"), table_name="package")
    for col in ("brochure_inclusions", "departure_cities", "brochure_tagline", "brochure_url", "brochure_mode",
                "visibility", "offer_ends_at", "offer_starts_at", "offer_label"):
        op.drop_column("package", col)

    op.drop_index(op.f("ix_media_tag"), table_name="media")
    for col in ("resource_type", "original_name", "provider", "tag"):
        op.drop_column("media", col)
