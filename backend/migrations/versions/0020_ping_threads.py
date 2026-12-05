"""Add Ping privacy, thread state and expiring attachments."""

from alembic import op
import sqlalchemy as sa

revision = '0020'
down_revision = '0019'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('user_settings', sa.Column('ping_privacy', sa.String(16)))
    op.create_table(
        'ping_threads',
        sa.Column('low_id', sa.Integer(), sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('high_id', sa.Integer(), sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('requester_id', sa.Integer(), sa.ForeignKey('users.id')),
        sa.Column('state', sa.String(10), nullable=False),
        sa.Column('vanish_mode', sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.CheckConstraint('low_id < high_id', name='ck_ping_thread_order'),
    )
    with op.batch_alter_table('messages') as batch:
        batch.add_column(sa.Column('expires_at', sa.DateTime(timezone=True)))
        batch.add_column(sa.Column('media_key', sa.String(100)))
        batch.add_column(sa.Column('media_kind', sa.String(10)))
        batch.add_column(sa.Column('view_once', sa.Boolean(), server_default=sa.false(), nullable=False))
        batch.add_column(sa.Column('viewed_at', sa.DateTime(timezone=True)))
        batch.add_column(sa.Column('shared_post_id', sa.Integer()))
        batch.add_column(sa.Column('shared_deal_id', sa.Integer()))
        batch.create_foreign_key('fk_messages_media_asset', 'media_assets', ['media_key'], ['filename'])
        batch.create_foreign_key('fk_messages_shared_post', 'posts', ['shared_post_id'], ['id'])
        batch.create_foreign_key('fk_messages_shared_deal', 'deals', ['shared_deal_id'], ['id'])
        batch.create_unique_constraint('uq_messages_media_asset', ['media_key'])
        batch.create_index('ix_messages_expires_at', ['expires_at'])
    primary_key = sa.inspect(op.get_bind()).get_pk_constraint('message_reactions')['name']
    with op.batch_alter_table('message_reactions', recreate='always',
                              naming_convention={'pk': 'pk_%(table_name)s'}) as batch:
        batch.drop_constraint(primary_key or 'pk_message_reactions', type_='primary')
        batch.create_primary_key('pk_message_reactions', ['message_id', 'user_id'])


def downgrade():
    op.execute(sa.text('DELETE FROM message_reactions WHERE user_id <> '
                       '(SELECT MIN(keep.user_id) FROM message_reactions keep WHERE keep.message_id = message_reactions.message_id)'))
    with op.batch_alter_table('message_reactions', recreate='always') as batch:
        batch.drop_constraint('pk_message_reactions', type_='primary')
        batch.create_primary_key('pk_message_reactions', ['message_id'])
    with op.batch_alter_table('messages') as batch:
        batch.drop_index('ix_messages_expires_at')
        batch.drop_constraint('uq_messages_media_asset', type_='unique')
        for key in ('fk_messages_media_asset', 'fk_messages_shared_post', 'fk_messages_shared_deal'):
            batch.drop_constraint(key, type_='foreignkey')
        for column in ('expires_at', 'media_key', 'media_kind', 'view_once', 'viewed_at', 'shared_post_id', 'shared_deal_id'):
            batch.drop_column(column)
    op.drop_table('ping_threads')
    with op.batch_alter_table('user_settings') as batch:
        batch.drop_column('ping_privacy')
