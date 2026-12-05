"""Add optional rating and Q&A attachments and two-option duel polls."""
from alembic import op
import sqlalchemy as sa

revision = '0019'
down_revision = '0018'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('post_polls', sa.Column('is_duel', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table(
        'post_prompts',
        sa.Column('post_id', sa.Integer(), sa.ForeignKey('posts.id'), primary_key=True),
        sa.Column('kind', sa.String(10), nullable=False),
        sa.Column('question', sa.String(280), nullable=False),
        sa.CheckConstraint("kind IN ('rate', 'ask')", name='ck_post_prompt_kind'),
    )
    op.create_table(
        'post_ratings',
        sa.Column('post_id', sa.Integer(), sa.ForeignKey('post_prompts.post_id'), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('score', sa.Integer(), nullable=False),
        sa.CheckConstraint('score BETWEEN 1 AND 10', name='ck_post_rating_score'),
    )
    op.create_table(
        'post_answers',
        sa.Column('post_id', sa.Integer(), sa.ForeignKey('post_prompts.post_id'), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('content', sa.String(600), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade():
    op.drop_table('post_answers')
    op.drop_table('post_ratings')
    op.drop_table('post_prompts')
    with op.batch_alter_table('post_polls') as batch:
        batch.drop_column('is_duel')
