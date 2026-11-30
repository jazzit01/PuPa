"""squads and student verification"""
from alembic import op
import sqlalchemy as sa

revision = '0014'
down_revision = '0013'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('student_verifications',
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('campus_id', sa.Integer(), nullable=False),
    sa.Column('status', sa.String(length=20), nullable=False),
    sa.Column('email', sa.String(length=254), nullable=True),
    sa.Column('otp_digest', sa.String(length=64), nullable=True),
    sa.Column('expires_at', sa.DateTime(), nullable=True),
    sa.Column('proof_key', sa.String(length=100), nullable=True),
    sa.ForeignKeyConstraint(['campus_id'], ['catalog_items.id'], ),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ),
    sa.PrimaryKeyConstraint('user_id')
    )
    op.create_table('project_squads',
    sa.Column('post_id', sa.Integer(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.ForeignKeyConstraint(['post_id'], ['posts.id'], ),
    sa.PrimaryKeyConstraint('post_id')
    )
    op.create_table('squad_members',
    sa.Column('post_id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(['post_id'], ['project_squads.post_id'], ),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ),
    sa.PrimaryKeyConstraint('post_id', 'user_id')
    )
    with op.batch_alter_table('squad_members', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_squad_members_user_id'), ['user_id'], unique=False)

    op.create_table('squad_messages',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('post_id', sa.Integer(), nullable=False),
    sa.Column('sender_id', sa.Integer(), nullable=False),
    sa.Column('client_id', sa.String(length=80), nullable=False),
    sa.Column('content', sa.String(length=4000), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.ForeignKeyConstraint(['post_id'], ['project_squads.post_id'], ),
    sa.ForeignKeyConstraint(['sender_id'], ['users.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('post_id', 'sender_id', 'client_id', name='uq_squad_message_client')
    )
    with op.batch_alter_table('squad_messages', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_squad_messages_post_id'), ['post_id'], unique=False)

    with op.batch_alter_table('catalog_items', schema=None) as batch_op:
        batch_op.add_column(sa.Column('student_email_domain', sa.String(length=253), nullable=True))
        batch_op.create_unique_constraint('uq_catalog_student_email_domain', ['student_email_domain'])

    with op.batch_alter_table('posts', schema=None) as batch_op:
        batch_op.add_column(sa.Column('category', sa.String(length=20), server_default='general', nullable=False))
        batch_op.add_column(sa.Column('roles_needed', sa.JSON(), server_default='[]', nullable=False))
        batch_op.add_column(sa.Column('campus_only', sa.Boolean(), server_default=sa.false(), nullable=False))

    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('student_verified_at', sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column('student_campus_id', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('student_email', sa.String(length=254), nullable=True))
        batch_op.create_unique_constraint('uq_users_student_email', ['student_email'])
        batch_op.create_foreign_key('fk_users_student_campus', 'catalog_items', ['student_campus_id'], ['id'])



def downgrade():
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_constraint('fk_users_student_campus', type_='foreignkey')
        batch_op.drop_constraint('uq_users_student_email', type_='unique')
        batch_op.drop_column('student_email')
        batch_op.drop_column('student_campus_id')
        batch_op.drop_column('student_verified_at')

    with op.batch_alter_table('posts', schema=None) as batch_op:
        batch_op.drop_column('campus_only')
        batch_op.drop_column('roles_needed')
        batch_op.drop_column('category')

    with op.batch_alter_table('catalog_items', schema=None) as batch_op:
        batch_op.drop_constraint('uq_catalog_student_email_domain', type_='unique')
        batch_op.drop_column('student_email_domain')

    with op.batch_alter_table('squad_messages', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_squad_messages_post_id'))

    op.drop_table('squad_messages')
    with op.batch_alter_table('squad_members', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_squad_members_user_id'))

    op.drop_table('squad_members')
    op.drop_table('project_squads')
    op.drop_table('student_verifications')
