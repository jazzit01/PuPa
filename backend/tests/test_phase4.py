from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from hashlib import sha512
from urllib.parse import urlsplit

import config
from models import City, Deal, Payment, User
from services import payu
from test_auth import signup
from test_security_foundation import headers, pair

PUNE = {'latitude': 18.5204, 'longitude': 73.8567}


def setup_business(api):
    client, factory, student, business = pair(api)
    with factory.begin() as db:
        bob = db.get(User, 2)
        bob.user_type = 'partner'
        bob.is_verified_partner = True
    return client, factory, student, business


def launch(client, business, **values):
    payload = {**PUNE, 'title': 'Campus coffee', 'discount_label': '30% off', 'radius_km': 1,
               'max_claims': 1, 'expires_at': (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat(), **values}
    result = client.post('/deals', headers=business, json=payload)
    assert result.status_code == 201, result.text
    return result.json()


def test_radius_and_single_use_qr(api):
    client, factory, student, business = setup_business(api)
    signup(client, username='other', email='other@example.com')
    other = headers(client, 'other')
    near = launch(client, business)
    far = launch(client, business, latitude=18.7204, title='Far coffee')
    browse = client.get('/deals/nearby', headers=student, params={'lat': PUNE['latitude'], 'lng': PUNE['longitude'], 'radius_km': 5})
    assert browse.status_code == 200, browse.text
    assert [item['id'] for item in browse.json()] == [near['id']]
    radar = client.get('/hotspots/radar', headers=student, params={'lat': PUNE['latitude'], 'lng': PUNE['longitude']})
    assert radar.status_code == 200, radar.text
    pin, = radar.json()['flash_deals']
    assert pin['id'] == near['id'] and pin['latitude'] == PUNE['latitude'] and pin['distance_km'] == 0
    assert client.get(f"/deals/{far['id']}", headers=student).json()['id'] == far['id']
    assert client.post(f"/deals/{far['id']}/claim", headers=student, json=PUNE).status_code == 201
    claim_path = f"/deals/{near['id']}/claim"
    first = client.post(claim_path, headers=student)
    assert first.status_code == 201, first.text
    assert client.post(claim_path, headers=student, json=PUNE).json() == first.json()
    assert client.post(claim_path, headers=other, json=PUNE).status_code == 409
    token = first.json()['qr_token']
    assert client.get('/deals/wallet', headers=other).json() == []
    assert client.post('/deals/redeem', headers=other, json={'qr_token': token}).status_code == 403
    with factory.begin() as db:
        other_user = db.query(User).filter_by(username='other').one()
        other_user.user_type = 'partner'
        other_user.is_verified_partner = True
    assert client.post('/deals/redeem', headers=other, json={'qr_token': token}).status_code == 404
    bad_token = token[:-1] + ('1' if token[-1] == '0' else '0')
    assert client.post('/deals/redeem', headers=business, json={'qr_token': bad_token}).status_code == 404
    def redeem(_):
        return client.post('/deals/redeem', headers=business, json={'qr_token': token}).status_code

    if factory.kw['bind'].dialect.name == 'postgresql':
        with ThreadPoolExecutor(max_workers=2) as workers:
            statuses = list(workers.map(redeem, range(2)))
    else:
        statuses = [redeem(0), redeem(1)]
    assert sorted(statuses) == [200, 409]
    claim_activity = client.get('/notifications/', headers=business).json()
    assert [item['type'] for item in claim_activity] == ['deal_claimed', 'deal_claimed']
    redeemed_activity = client.get('/notifications/', headers=student).json()
    assert [item['type'] for item in redeemed_activity] == ['deal_redeemed']
    notification_id = redeemed_activity[0]['id']
    assert client.post(f'/notifications/{notification_id}/read', headers=other).status_code == 404
    assert client.post(f'/notifications/{notification_id}/read', headers=student).status_code == 200
    assert client.get('/notifications/unread_count', headers=student).json() == {'count': 0}
    assert client.get('/deals/wallet', headers=student).json()[0]['qr_token'] is None
    assert next(row for row in client.get('/deals/mine', headers=business).json() if row['id'] == near['id'])['redeemed_count'] == 1
    with factory.begin() as db:
        db.get(City, 'pune').is_active = False
    assert client.get('/deals/nearby', headers=student, params={'lat': PUNE['latitude'], 'lng': PUNE['longitude']}).json() == []


def test_payu_reference_hashes():
    fields = {'key': 'merchant', 'txnid': 'txn', 'amount': '20.00', 'productinfo': 'flash_boost',
              'firstname': 'Name', 'email': 'a@example.com', 'udf1': '7', 'udf2': '9'}
    expected = sha512(b'merchant|txn|20.00|flash_boost|Name|a@example.com|7|9|||||||||salt').hexdigest()
    assert payu.request_hash(fields, 'salt') == expected
    fields.update(status='success', additionalCharges='2.00')
    fields['hash'] = sha512(b'2.00|salt|success|||||||||9|7|a@example.com|Name|flash_boost|20.00|txn|merchant').hexdigest()
    assert payu.valid_callback(fields, 'salt')
    for name in ('txnid', 'status', 'additionalCharges', 'amount', 'udf2'):
        assert not payu.valid_callback({**fields, name: 'tampered'}, 'salt')


def test_payu_checkout_replay_and_test_entitlement(api, monkeypatch):
    client, factory, student, business = setup_business(api)
    for key, value in {'PAYU_MERCHANT_KEY': 'merchant', 'PAYU_MERCHANT_SALT': 'salt', 'PAYU_ENV': 'test',
                       'PAYU_PUBLIC_BASE_URL': 'https://example.com', 'PAYU_PRO_AMOUNT_INR': '199.00',
                       'PAYU_BOOST_AMOUNT_INR': '49.00'}.items():
        monkeypatch.setattr(config, key, value)
    pro = {'plan_type': 'business_pro', 'phone': '9999999999'}
    assert client.post('/payments/payu/initiate', headers=student, json=pro).status_code == 403
    deal = launch(client, business)
    for request, ref, amount in [(pro, '100', '199.00'),
                                 ({**pro, 'plan_type': 'flash_boost', 'deal_id': deal['id']}, '101', '49.00')]:
        response = client.post('/payments/payu/initiate', headers=business, json=request)
        assert response.status_code == 201, response.text
        data = response.json()
        txnid = data['txnid']
        assert data['amount_inr'] == amount
        assert client.get(f'/payments/payu/status/{txnid}', headers=student).status_code == 404
        link = urlsplit(data['checkout_url'])
        checkout = client.get(f'{link.path}?{link.query}')
        assert checkout.status_code == 200, checkout.text
        assert 'https://test.payu.in/_payment' in checkout.text
        with factory() as db:
            fields = dict(db.query(Payment).filter_by(txnid=txnid).one().checkout_fields)
        fields.update(status='success', mihpayid=ref)
        fields['hash'] = payu.reverse_hash(fields, 'salt')
        callback = '/payments/payu/webhook'
        assert client.post(callback, data={**fields, 'amount': '1.00'}).status_code == 400
        resigned = {**fields, 'amount': '1.00'}
        resigned['hash'] = payu.reverse_hash(resigned, 'salt')
        assert client.post(callback, data=resigned).status_code == 400
        confirmed = client.post(callback, data=fields)
        assert confirmed.status_code == 200, confirmed.text
        assert confirmed.json()['status'] == 'succeeded'
        with factory() as db:
            before = db.get(User, 2).business_pro_test_until
        browser = client.post('/payments/payu/return', data=fields)
        assert browser.status_code == 200, browser.text
        assert f'wson://payment-return?txnid={txnid}' in browser.text
        with factory() as db:
            assert db.get(User, 2).business_pro_test_until == before
    with factory() as db:
        assert db.get(User, 2).business_pro_test_until is not None
        assert db.get(User, 2).business_pro_until is None
        assert db.get(Deal, deal['id']).is_test_boosted
        assert not db.get(Deal, deal['id']).is_boosted


def test_live_capture_required_and_admin_commerce(api, monkeypatch):
    client, factory, student, business = setup_business(api)
    signup(client, username='reviewer', email='reviewer@example.com')
    reviewer = headers(client, 'reviewer')
    signup(client, username='pending', email='pending@example.com')
    with factory.begin() as db:
        db.query(User).filter_by(username='reviewer').one().role = 'admin'
        pending = db.query(User).filter_by(username='pending').one()
        pending.user_type = 'partner'
        pending_id = pending.id
    assert client.get('/admin/api/commerce', headers=student).status_code == 403
    assert client.get('/admin/api/business-reviews', headers=reviewer).json()[0]['id'] == pending_id
    review = f'/admin/api/business-reviews/{pending_id}'
    assert client.post(review, headers=reviewer, json={'approve': True}).json()['status'] == 'approved'
    assert client.post(review, headers=reviewer, json={'approve': False}).status_code == 409
    for key, value in {'PAYU_MERCHANT_KEY': 'merchant', 'PAYU_MERCHANT_SALT': 'salt', 'PAYU_ENV': 'live',
                       'PAYU_PUBLIC_BASE_URL': 'https://example.com', 'PAYU_PRO_AMOUNT_INR': '199.00'}.items():
        monkeypatch.setattr(config, key, value)
    assert client.get('/community/config').json()['billing_enabled']
    deal = launch(client, business)
    row = client.post('/payments/payu/initiate', headers=business, json={'plan_type': 'business_pro', 'phone': '9999999999'})
    assert row.status_code == 201, row.text
    with factory() as db:
        fields = dict(db.query(Payment).filter_by(txnid=row.json()['txnid']).one().checkout_fields)
    fields.update(status='success', mihpayid='2468')
    fields['hash'] = payu.reverse_hash(fields, 'salt')
    monkeypatch.setattr(payu, 'verified_live_payment', lambda payment, reference: False)
    assert client.post('/payments/payu/webhook', data=fields).status_code == 409
    monkeypatch.setattr(payu, 'verified_live_payment', lambda payment, reference: reference == '2468')
    result = client.post('/payments/payu/webhook', data=fields)
    assert result.status_code == 200, result.text
    with factory() as db:
        assert db.get(User, 2).business_pro_until is not None
    totals = client.get('/admin/api/commerce', headers=reviewer).json()
    assert float(totals['payu_revenue_inr']) == 199 and totals['active_flash_deals'] == 1
    city = '/admin/api/cities/pune'
    assert client.patch(city, headers=business, json={'is_active': False}).status_code == 403
    assert not client.patch(city, headers=reviewer, json={'is_active': False}).json()['is_active']
    assert client.post(f"/deals/{deal['id']}/claim", headers=student, json=PUNE).status_code == 409
    assert client.get('/admin/api/commerce', headers=reviewer).json()['active_flash_deals'] == 0
