"""deals and payu"""
from alembic import op
import sqlalchemy as sa

revision = '0015'
down_revision = '0014'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('deals',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('business_id', sa.Integer(), nullable=False),
    sa.Column('city_id', sa.String(length=64), server_default='pune', nullable=False),
    sa.Column('campus_id', sa.Integer(), nullable=True),
    sa.Column('title', sa.String(length=100), nullable=False),
    sa.Column('discount_label', sa.String(length=40), nullable=False),
    sa.Column('latitude', sa.Float(), nullable=False),
    sa.Column('longitude', sa.Float(), nullable=False),
    sa.Column('radius_km', sa.Float(), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('max_claims', sa.Integer(), nullable=False),
    sa.Column('claims_count', sa.Integer(), server_default='0', nullable=False),
    sa.Column('is_boosted', sa.Boolean(), server_default=sa.false(), nullable=False),
    sa.Column('is_test_boosted', sa.Boolean(), server_default=sa.false(), nullable=False),
    sa.Column('status', sa.String(length=20), server_default='active', nullable=False),
    sa.CheckConstraint('claims_count >= 0 AND claims_count <= max_claims', name='ck_deal_capacity'),
    sa.ForeignKeyConstraint(['business_id'], ['users.id'], ),
    sa.ForeignKeyConstraint(['campus_id'], ['catalog_items.id'], ),
    sa.ForeignKeyConstraint(['city_id'], ['cities.id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    with op.batch_alter_table('deals', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_deals_business_id'), ['business_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_deals_city_id'), ['city_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_deals_expires_at'), ['expires_at'], unique=False)
        batch_op.create_index(batch_op.f('ix_deals_latitude'), ['latitude'], unique=False)

    op.create_table('deal_claims',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('deal_id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('qr_token', sa.String(length=96), nullable=False),
    sa.Column('claimed_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.Column('redeemed_at', sa.DateTime(timezone=True), nullable=True),
    sa.ForeignKeyConstraint(['deal_id'], ['deals.id'], ),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('deal_id', 'user_id', name='uq_deal_student_claim'),
    sa.UniqueConstraint('qr_token')
    )
    with op.batch_alter_table('deal_claims', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_deal_claims_deal_id'), ['deal_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_deal_claims_user_id'), ['user_id'], unique=False)

    op.create_table('payments',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('deal_id', sa.Integer(), nullable=True),
    sa.Column('txnid', sa.String(length=32), nullable=False),
    sa.Column('plan_type', sa.String(length=20), nullable=False),
    sa.Column('amount_inr', sa.Numeric(precision=10, scale=2), nullable=False),
    sa.Column('status', sa.String(length=20), server_default='pending', nullable=False),
    sa.Column('payu_mihpayid', sa.String(length=64), nullable=True),
    sa.Column('environment', sa.String(length=4), nullable=False),
    sa.Column('checkout_fields', sa.JSON(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.ForeignKeyConstraint(['deal_id'], ['deals.id'], ),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('payu_mihpayid'),
    sa.UniqueConstraint('txnid')
    )
    with op.batch_alter_table('payments', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_payments_user_id'), ['user_id'], unique=False)
        condition = sa.text("status = 'pending' AND deal_id IS NOT NULL")
        batch_op.create_index('uq_pending_deal_checkout', ['deal_id', 'environment'], unique=True,
                              postgresql_where=condition, sqlite_where=condition)

    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('business_review_status', sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column('business_pro_until', sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column('business_pro_test_until', sa.DateTime(timezone=True), nullable=True))



def downgrade():
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_column('business_pro_test_until')
        batch_op.drop_column('business_pro_until')
        batch_op.drop_column('business_review_status')

    with op.batch_alter_table('payments', schema=None) as batch_op:
        batch_op.drop_index('uq_pending_deal_checkout')
        batch_op.drop_index(batch_op.f('ix_payments_user_id'))

    op.drop_table('payments')
    with op.batch_alter_table('deal_claims', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_deal_claims_user_id'))
        batch_op.drop_index(batch_op.f('ix_deal_claims_deal_id'))

    op.drop_table('deal_claims')
    with op.batch_alter_table('deals', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_deals_latitude'))
        batch_op.drop_index(batch_op.f('ix_deals_expires_at'))
        batch_op.drop_index(batch_op.f('ix_deals_city_id'))
        batch_op.drop_index(batch_op.f('ix_deals_business_id'))

    op.drop_table('deals')
