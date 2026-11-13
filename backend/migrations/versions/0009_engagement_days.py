"""Bounded daily engagement and honest new-registration cohorts."""
from alembic import op
import sqlalchemy as sa
revision = '0009'
down_revision = '0008'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('users') as batch:
        # Legacy signup dates are unknown: never invent retention history.
        batch.add_column(sa.Column('registered_on', sa.Date(), nullable=True))
    op.create_table('activity_days',
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('day', sa.Date(), primary_key=True),
        sa.Column('kind', sa.String(32), primary_key=True))
    op.create_index('ix_activity_days_day', 'activity_days', ['day'])


def downgrade():
    op.drop_index('ix_activity_days_day', table_name='activity_days')
    op.drop_table('activity_days')
    with op.batch_alter_table('users') as batch:
        batch.drop_column('registered_on')
