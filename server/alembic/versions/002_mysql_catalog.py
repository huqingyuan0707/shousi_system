"""mysql catalog, rules and bigint timestamps

Revision ID: 002_mysql_catalog
Revises: 001_init
Create Date: 2026-12-26
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "002_mysql_catalog"
down_revision: Union[str, None] = "001_init"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column("users", "created_at", existing_type=sa.Integer(), type_=sa.BigInteger())
    op.alter_column("coupon_wallet", "used_at", existing_type=sa.Integer(), type_=sa.BigInteger())
    op.alter_column("orders", "created_at", existing_type=sa.Integer(), type_=sa.BigInteger())
    op.alter_column("orders", "pay_deadline", existing_type=sa.Integer(), type_=sa.BigInteger())
    op.alter_column("payments", "created_at", existing_type=sa.Integer(), type_=sa.BigInteger())
    op.alter_column("payments", "paid_at", existing_type=sa.Integer(), type_=sa.BigInteger())
    op.create_table(
        "categories",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("name", sa.String(40)),
        sa.Column("sort_order", sa.Integer()),
    )
    op.create_table(
        "dishes",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("category_id", sa.String(40), index=True),
        sa.Column("price", sa.Integer()),
        sa.Column("sort_order", sa.Integer()),
        sa.Column("payload", sa.JSON()),
    )
    op.create_table(
        "coupons",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("payload", sa.JSON()),
    )
    op.create_table(
        "stores",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("sort_order", sa.Integer()),
        sa.Column("payload", sa.JSON()),
    )
    op.create_table(
        "shop_config",
        sa.Column("key", sa.String(40), primary_key=True),
        sa.Column("payload", sa.JSON()),
    )


def downgrade() -> None:
    op.drop_table("shop_config")
    op.drop_table("stores")
    op.drop_table("coupons")
    op.drop_table("dishes")
    op.drop_table("categories")
    op.alter_column("payments", "paid_at", existing_type=sa.BigInteger(), type_=sa.Integer())
    op.alter_column("payments", "created_at", existing_type=sa.BigInteger(), type_=sa.Integer())
    op.alter_column("orders", "pay_deadline", existing_type=sa.BigInteger(), type_=sa.Integer())
    op.alter_column("orders", "created_at", existing_type=sa.BigInteger(), type_=sa.Integer())
    op.alter_column("coupon_wallet", "used_at", existing_type=sa.BigInteger(), type_=sa.Integer())
    op.alter_column("users", "created_at", existing_type=sa.BigInteger(), type_=sa.Integer())
