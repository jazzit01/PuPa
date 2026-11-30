"""Add city and coordinate fields for location-aware records."""
from alembic import op
import sqlalchemy as sa

revision = '0013'
down_revision = '0012'
branch_labels = None
depends_on = None


def upgrade():
    cities = op.create_table(
        'cities',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('name', sa.String(120), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('center_lat', sa.Float(), nullable=False),
        sa.Column('center_lng', sa.Float(), nullable=False),
    )
    op.bulk_insert(cities, [dict(id='pune', name='Pune', is_active=True, center_lat=18.5204, center_lng=73.8567)])

    for table in ('users', 'posts', 'community_entries'):
        with op.batch_alter_table(table) as batch:
            batch.add_column(sa.Column('city_id', sa.String(64), server_default='pune'))
            batch.add_column(sa.Column('campus_id', sa.Integer()))
            batch.create_foreign_key(f'fk_{table}_city_id', 'cities', ['city_id'], ['id'])
            batch.create_index(f'ix_{table}_city_id', ['city_id'])
            batch.create_index(f'ix_{table}_campus_id', ['campus_id'])
            for coordinate in ('latitude', 'longitude'):
                if table != 'users':
                    batch.add_column(sa.Column(coordinate, sa.Float()))
                batch.create_index(f'ix_{table}_{coordinate}', [coordinate])

    op.execute('UPDATE posts SET latitude = location_lat, longitude = location_long')
    op.add_column('media_assets', sa.Column('storage_backend', sa.String(12), nullable=False, server_default='legacy'))
    op.add_column('media_assets', sa.Column('upload_id', sa.String(32)))
    op.create_index('ix_media_assets_upload_id', 'media_assets', ['upload_id'], unique=True)
    op.add_column('posts', sa.Column('media_key', sa.String(100)))


def downgrade():
    with op.batch_alter_table('posts') as batch:
        batch.drop_column('media_key')
    with op.batch_alter_table('media_assets') as batch:
        batch.drop_index('ix_media_assets_upload_id')
        batch.drop_column('upload_id')
        batch.drop_column('storage_backend')
    for table in ('community_entries', 'posts', 'users'):
        with op.batch_alter_table(table) as batch:
            batch.drop_constraint(f'fk_{table}_city_id', type_='foreignkey')
            for column in ('latitude', 'longitude', 'campus_id', 'city_id'):
                batch.drop_index(f'ix_{table}_{column}')
                if table != 'users' or column not in ('latitude', 'longitude'):
                    batch.drop_column(column)
    op.drop_table('cities')
