"""Optional, explicitly published business contact details."""
from alembic import op
import sqlalchemy as sa
revision = '0010'
down_revision = '0009'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('users') as batch:
        batch.add_column(sa.Column('contact_details', sa.String(300), nullable=True))


def downgrade():
    with op.batch_alter_table('users') as batch:
        batch.drop_column('contact_details')
