import pytest
from models import User
from routers.auth import create_access_token, get_password_hash, verify_password


def signup(client, **changes):
    payload = dict(username='alice', email='alice@example.com', password='StrongPass123',
                   full_name='Alice', dob='2000-01-01', gender='Other', user_type='normal')
    payload.update(changes)
    return client.post('/auth/signup', json=payload)


def login(client, username='alice', password='StrongPass123'):
    return client.post('/auth/token', data={'username': username, 'password': password})


def test_signup_login_and_password_change(api):
    client, _ = api
    assert signup(client).status_code == 200
    for identity in ('alice', 'alice@example.com', '  @Alice  ', '  ALICE@example.com  '):
        response = login(client, identity)
        assert response.status_code == 200
        assert response.json()['user']['username'] == 'alice'
    assert login(client, '@alice', 'wrong').status_code == 401
    headers = {'Authorization': 'Bearer ' + response.json()['access_token']}
    assert client.put('/users/password', headers=headers, json={
        'old_password': 'wrong', 'new_password': 'Changed123'}).status_code == 400
    assert client.put('/users/password', headers=headers, json={
        'old_password': 'StrongPass123', 'new_password': 'Changed123'}).status_code == 200
    assert login(client).status_code == 401
    assert login(client, password='Changed123').status_code == 200


@pytest.mark.parametrize('plan', [None, 'monthly', 'yearly', 'admin', 'free_tier'])
def test_business_signup_is_free_and_unverified(api, plan):
    client, factory = api
    assert signup(client, user_type='partner', selected_plan=plan, is_verified_partner=True).status_code == 200
    with factory() as db:
        user = db.query(User).one()
        assert user.selected_plan == 'free_tier'
        assert user.is_verified_partner is False


def test_personal_account_cannot_claim_paid_plan_or_admin(api):
    client, factory = api
    assert signup(client, selected_plan='yearly').status_code == 200
    with factory() as db:
        assert db.query(User).one().selected_plan is None
    assert signup(client, username='admin', email='admin@example.com', user_type='admin').status_code == 422


def test_reset_cannot_take_over_account_or_enumerate_emails(api):
    client, _ = api
    assert signup(client).status_code == 200
    responses = [client.post('/auth/forgot-password', json={
        'email': email, 'new_password': 'Attacker123'}) for email in ('alice@example.com', 'missing@example.com')]
    assert [r.status_code for r in responses] == [503, 503]
    assert responses[0].json() == responses[1].json()
    assert login(client).status_code == 200
    assert login(client, password='Attacker123').status_code == 401


def test_inactive_account_cannot_login_or_use_existing_token(api):
    client, factory = api
    assert signup(client).status_code == 200
    token = login(client).json()['access_token']
    with factory() as db:
        user = db.query(User).one()
        user.is_active = False
        db.commit()
    assert login(client).status_code == 401
    assert client.get('/users/me', headers={'Authorization': 'Bearer ' + token}).status_code == 401


@pytest.mark.parametrize('token', ['broken', create_access_token({'sub': 'missing'})])
def test_invalid_credentials_are_rejected(api, token):
    client, _ = api
    assert client.get('/users/me', headers={'Authorization': 'Bearer ' + token}).status_code == 401


@pytest.mark.parametrize('password', ['short', 'a' * 73, '🔐' * 19])
def test_password_limits_reject_without_crashing(api, password):
    client, _ = api
    assert signup(client, password=password).status_code == 422


def test_hash_roundtrip_and_legacy_bcrypt_compatibility():
    hashed = get_password_hash('StrongPass123')
    assert hashed.startswith('$2b$')
    assert verify_password('StrongPass123', hashed)
    assert verify_password('StrongPass123', '$2a$' + hashed[4:])
    assert not verify_password('wrong', hashed)
    assert not verify_password('a' * 73, hashed)
    assert not verify_password('StrongPass123', 'invalid')


def test_invalid_dob_is_validation_error(api):
    client, _ = api
    assert signup(client, dob='not-a-date').status_code == 422


def test_plan_and_verification_do_not_purchase_feed_prominence(api):
    from datetime import datetime
    from models import Post
    from routers.posts import decorate_posts
    client, factory = api
    assert signup(client).status_code == 200
    assert signup(client, username='business', email='business@example.com', user_type='partner').status_code == 200
    with factory() as db:
        viewer = db.query(User).filter_by(username='alice').one()
        business = db.query(User).filter_by(username='business').one()
        post = Post(owner=business, content='Hello', created_at=datetime.utcnow())
        db.add(post)
        db.commit()
        free_score = decorate_posts([post], db, viewer)[0].feed_score
        business.selected_plan = None
        ordinary_score = decorate_posts([post], db, viewer)[0].feed_score
        business.is_verified_partner = True
        verified_score = decorate_posts([post], db, viewer)[0].feed_score
        assert abs(free_score - ordinary_score) < 0.01
        assert abs(verified_score - ordinary_score) < 0.01
