"""Privacy-filtered campus reply notification targets."""
from alembic import op
import sqlalchemy as sa
revision = '0011'
down_revision = '0010'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('notifications') as batch:
        batch.add_column(sa.Column('entry_id', sa.Integer(), nullable=True))
        batch.create_foreign_key('fk_notifications_entry_id', 'community_entries', ['entry_id'], ['id'])


def downgrade():
    with op.batch_alter_table('notifications') as batch:
        batch.drop_constraint('fk_notifications_entry_id', type_='foreignkey')
        batch.drop_column('entry_id')
