"""initial schema

Revision ID: 001_init
Revises:
Create Date: 2026-12-26
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "001_init"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("openid", sa.String(64), unique=True),
        sa.Column("nickname", sa.String(20)),
        sa.Column("avatar", sa.String(200)),
        sa.Column("member_level", sa.String(20)),
        sa.Column("points", sa.Integer()),
        sa.Column("role", sa.String(20)),
        sa.Column("created_at", sa.Integer()),
    )
    op.create_table(
        "addresses",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("user_id", sa.String(40), index=True),
        sa.Column("name", sa.String(40)),
        sa.Column("phone", sa.String(20)),
        sa.Column("detail", sa.String(200)),
        sa.Column("is_default", sa.Boolean()),
    )
    op.create_table(
        "store_stock",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("store_id", sa.String(40), index=True),
        sa.Column("dish_id", sa.String(40), index=True),
        sa.Column("remaining", sa.Integer()),
        sa.Column("on_sale", sa.Boolean()),
        sa.UniqueConstraint("store_id", "dish_id", name="uq_store_dish"),
    )
    op.create_table(
        "coupon_wallet",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.String(40), index=True),
        sa.Column("coupon_id", sa.String(40)),
        sa.Column("used", sa.Boolean()),
        sa.Column("order_no", sa.String(32)),
        sa.Column("used_at", sa.Integer()),
        sa.UniqueConstraint("user_id", "coupon_id", name="uq_user_coupon"),
    )
    op.create_table(
        "favorites",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.String(40), index=True),
        sa.Column("dish_id", sa.String(40)),
        sa.UniqueConstraint("user_id", "dish_id", name="uq_user_fav"),
    )
    op.create_table(
        "orders",
        sa.Column("order_no", sa.String(32), primary_key=True),
        sa.Column("user_id", sa.String(40), index=True),
        sa.Column("store_id", sa.String(40), index=True),
        sa.Column("status", sa.String(32), index=True),
        sa.Column("created_at", sa.Integer(), index=True),
        sa.Column("pay_deadline", sa.Integer()),
        sa.Column("payload", sa.JSON()),
    )
    op.create_table(
        "payments",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("order_no", sa.String(32), index=True),
        sa.Column("user_id", sa.String(40), index=True),
        sa.Column("channel", sa.String(20)),
        sa.Column("amount", sa.Integer()),
        sa.Column("status", sa.String(20)),
        sa.Column("transaction_id", sa.String(64)),
        sa.Column("idempotency_key", sa.String(64), unique=True),
        sa.Column("created_at", sa.Integer()),
        sa.Column("paid_at", sa.Integer()),
        sa.Column("raw", sa.Text()),
    )


def downgrade() -> None:
    op.drop_table("payments")
    op.drop_table("orders")
    op.drop_table("favorites")
    op.drop_table("coupon_wallet")
    op.drop_table("store_stock")
    op.drop_table("addresses")
    op.drop_table("users")
