"""Retire deal squads while preserving individual claims and remaining inventory."""
from alembic import op
import sqlalchemy as sa

revision = '0017'
down_revision = '0016'
branch_labels = None
depends_on = None


def upgrade():
    op.drop_table('deal_group_members')
    op.drop_table('deal_groups')
    with op.batch_alter_table('deals') as batch:
        batch.drop_column('squad_size')


def downgrade():
    with op.batch_alter_table('deals') as batch:
        batch.add_column(sa.Column('squad_size', sa.Integer(), server_default='1', nullable=False))
    op.create_table(
        'deal_groups',
        sa.Column('code', sa.String(32), primary_key=True),
        sa.Column('deal_id', sa.Integer(), sa.ForeignKey('deals.id'), nullable=False),
        sa.Column('unlocked', sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.create_index('ix_deal_groups_deal_id', 'deal_groups', ['deal_id'])
    op.create_table(
        'deal_group_members',
        sa.Column('deal_id', sa.Integer(), sa.ForeignKey('deals.id'), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('code', sa.String(32), sa.ForeignKey('deal_groups.code'), nullable=False),
    )
    op.create_index('ix_deal_group_members_code', 'deal_group_members', ['code'])
