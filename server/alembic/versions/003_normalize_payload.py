"""normalize dish and order fields out of JSON payload

Revision ID: 003_normalize_payload
Revises: 002_mysql_catalog
Create Date: 2026-12-28
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect

revision: str = "003_normalize_payload"
down_revision: Union[str, None] = "002_mysql_catalog"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DISH_COLUMNS = [
    sa.Column("name", sa.String(80), nullable=False, server_default=""),
    sa.Column("image", sa.String(200), nullable=False, server_default=""),
    sa.Column("price_unit", sa.String(20), nullable=False, server_default=""),
    sa.Column("desc", sa.String(200), nullable=False, server_default=""),
    sa.Column("detail_desc", sa.String(400), nullable=False, server_default=""),
    sa.Column("sales", sa.Integer(), nullable=False, server_default="0"),
    sa.Column("rating", sa.String(8), nullable=False, server_default=""),
    sa.Column("badge", sa.String(20), nullable=False, server_default=""),
    sa.Column("tags", sa.JSON(), nullable=True),
    sa.Column("spec_groups", sa.JSON(), nullable=True),
    sa.Column("ingredients", sa.String(200), nullable=False, server_default=""),
    sa.Column("stock", sa.Integer(), nullable=False, server_default="0"),
    sa.Column("on_sale", sa.Boolean(), nullable=False, server_default=sa.true()),
]

ORDER_COLUMNS = [
    sa.Column("delivery_type", sa.String(20), nullable=False, server_default="delivery"),
    sa.Column("store_name", sa.String(80), nullable=False, server_default=""),
    sa.Column("item_count", sa.Integer(), nullable=False, server_default="0"),
    sa.Column("goods_amount", sa.Integer(), nullable=False, server_default="0"),
    sa.Column("packing_fee", sa.Integer(), nullable=False, server_default="0"),
    sa.Column("delivery_fee", sa.Integer(), nullable=False, server_default="0"),
    sa.Column("coupon_id", sa.String(40), nullable=True),
    sa.Column("coupon_title", sa.String(40), nullable=True),
    sa.Column("coupon_discount", sa.Integer(), nullable=False, server_default="0"),
    sa.Column("total_amount", sa.Integer(), nullable=False, server_default="0"),
    sa.Column("pickup_code", sa.String(8), nullable=True),
    sa.Column("pickup_time", sa.String(40), nullable=True),
    sa.Column("delivery_time", sa.String(40), nullable=True),
    sa.Column("remark", sa.String(100), nullable=False, server_default=""),
    sa.Column("estimated_at", sa.BigInteger(), nullable=True),
    sa.Column("paid_at", sa.BigInteger(), nullable=True),
    sa.Column("accepted_at", sa.BigInteger(), nullable=True),
    sa.Column("pickup_ready_at", sa.BigInteger(), nullable=True),
    sa.Column("delivering_at", sa.BigInteger(), nullable=True),
    sa.Column("completed_at", sa.BigInteger(), nullable=True),
    sa.Column("cancelled_at", sa.BigInteger(), nullable=True),
    sa.Column("closed_at", sa.BigInteger(), nullable=True),
    sa.Column("refunded_at", sa.BigInteger(), nullable=True),
    sa.Column("updated_at", sa.BigInteger(), nullable=True),
    sa.Column("pay_channel", sa.String(20), nullable=True),
    sa.Column("transaction_id", sa.String(64), nullable=True),
    sa.Column("cancel_reason", sa.String(50), nullable=True),
    sa.Column("cancelled_by", sa.String(20), nullable=True),
    sa.Column("refund_status", sa.String(20), nullable=False, server_default="none"),
    sa.Column("reviewed", sa.Boolean(), nullable=False, server_default=sa.false()),
    sa.Column("items", sa.JSON(), nullable=True),
    sa.Column("address", sa.JSON(), nullable=True),
    sa.Column("contact", sa.JSON(), nullable=True),
    sa.Column("pickup_store", sa.JSON(), nullable=True),
    sa.Column("review", sa.JSON(), nullable=True),
    sa.Column("after_sale", sa.JSON(), nullable=True),
]


def _existing(table: str) -> set[str]:
    bind = op.get_bind()
    inspector = inspect(bind)
    if table not in inspector.get_table_names():
        return set()
    return {col["name"] for col in inspector.get_columns(table)}


def _add_columns(table: str, columns: list[sa.Column]) -> None:
    existing = _existing(table)
    for column in columns:
        if column.name in existing:
            continue
        op.add_column(table, column.copy())


def upgrade() -> None:
    _add_columns("dishes", DISH_COLUMNS)
    _add_columns("orders", ORDER_COLUMNS)
    bind = op.get_bind()
    if bind.dialect.name == "mysql":
        op.alter_column("dishes", "payload", existing_type=sa.JSON(), nullable=True)
        op.alter_column("orders", "payload", existing_type=sa.JSON(), nullable=True)


def downgrade() -> None:
    for column in reversed(ORDER_COLUMNS):
        if column.name in _existing("orders"):
            op.drop_column("orders", column.name)
    for column in reversed(DISH_COLUMNS):
        if column.name in _existing("dishes"):
            op.drop_column("dishes", column.name)
