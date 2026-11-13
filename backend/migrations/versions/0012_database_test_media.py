"""Bounded private media storage for free ephemeral staging hosts."""
from alembic import op
import sqlalchemy as sa
revision = '0012'
down_revision = '0011'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('media_blobs',
        sa.Column('filename', sa.String(100), sa.ForeignKey('media_assets.filename', ondelete='CASCADE'), primary_key=True),
        sa.Column('content', sa.LargeBinary(), nullable=False))


def downgrade():
    op.drop_table('media_blobs')
