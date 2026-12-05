"""Track reaction recency and per-day Campus Buzz push delivery."""
from alembic import op
import sqlalchemy as sa

revision = '0018'
down_revision = '0017'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('post_reactions', sa.Column('buzz_at', sa.DateTime(timezone=True)))
    op.create_index('ix_post_reactions_buzz_at', 'post_reactions', ['buzz_at'])
    op.create_table(
        'campus_buzz_deliveries',
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('day', sa.Date(), primary_key=True),
    )


def downgrade():
    op.drop_table('campus_buzz_deliveries')
    op.drop_index('ix_post_reactions_buzz_at', table_name='post_reactions')
    with op.batch_alter_table('post_reactions') as batch:
        batch.drop_column('buzz_at')
