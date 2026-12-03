from datetime import datetime, timezone, timedelta
import pytest
from models import User, CatalogItem, AuditLog, CommunityEntry
from test_auth import signup
from test_security_foundation import pair


def setup_catalog(api):
    client, factory, alice, bob = pair(api)
    with factory() as db:
        db.get(User, 1).role = 'admin'; db.commit()
    ids = {}
    for kind in ('college', 'category', 'place'):
        result = client.post('/admin/api/catalog', headers=alice, json={'kind': kind, 'name': 'Pune ' + kind, 'reason': 'Test catalog setup'})
        assert result.status_code == 201, result.text
        ids[kind] = result.json()['id']
    return client, factory, alice, bob, ids


@pytest.mark.parametrize('kind', ['discussion', 'review', 'project', 'collaboration', 'event', 'service', 'opportunity', 'offer'])
def test_community_kinds_create_list_reply_edit_close_and_remove(api, kind):
    client, factory, alice, bob, ids = setup_catalog(api)
    with factory() as db:
        db.get(User, 1).user_type = 'partner'; db.commit()
    payload = {'kind': kind, 'title': 'Pune student project', 'body': 'Looking for collaborators', 'college_id': ids['college'], 'category_id': ids['category'], 'place_id': ids['place']}
    if kind == 'review': payload['rating'] = 4
    if kind == 'event': payload['starts_at'] = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    created = client.post('/community/entries', headers=alice, json=payload)
    assert created.status_code == 201, created.text
    entry_id = created.json()['id']
    rows = client.get(f'/community/entries?kind={kind}&college_id={ids["college"]}', headers=bob).json()
    assert [row['id'] for row in rows] == [entry_id]
    assert 'password_hash' not in created.text and 'email' not in created.text
    assert client.post(f'/community/entries/{entry_id}/replies', headers=bob, json={'body': 'Interested!'}).status_code == 201
    assert client.get(f'/community/entries/{entry_id}/replies', headers=alice).json()[0]['body'] == 'Interested!'
    payload['body'] = 'Updated details'
    assert client.put(f'/community/entries/{entry_id}', headers=bob, json=payload).status_code == 403
    assert client.put(f'/community/entries/{entry_id}', headers=alice, json=payload).status_code == 200
    payload['status'] = 'closed'
    assert client.put(f'/community/entries/{entry_id}', headers=alice, json=payload).status_code == 200
    assert client.post(f'/community/entries/{entry_id}/replies', headers=bob, json={'body': 'Late'}).status_code == 409
    assert client.delete(f'/community/entries/{entry_id}', headers=alice).status_code == 200
    assert client.get(f'/community/entries/{entry_id}', headers=bob).status_code == 404
    assert client.patch(f'/admin/api/entries/{entry_id}/visibility', headers=alice, json={'hidden': False, 'reason': 'Cannot restore user deletion'}).status_code == 404


def test_community_validation_catalogs_unique_reviews_and_free_offers(api):
    client, factory, alice, bob, ids = setup_catalog(api)
    base = {'kind': 'discussion', 'title': 'Test discussion', 'body': 'Details'}
    assert client.post('/community/entries', headers=bob, json={**base, 'kind': 'offer'}).status_code == 403
    for invalid in ({'kind': 'event'}, {'kind': 'review'}, {'rating': 5}, {'college_id': ids['category']}, {'external_url': 'http://unsafe.example'}, {'title': '  '}):
        assert client.post('/community/entries', headers=bob, json={**base, **invalid}).status_code == 422
    review = {**base, 'kind': 'review', 'college_id': ids['college'], 'rating': 5}
    assert client.post('/community/entries', headers=bob, json=review).status_code == 201
    assert client.post('/community/entries', headers=bob, json=review).status_code == 409
    with factory() as db:
        assert db.query(CommunityEntry).count() == 1
    event = client.post('/community/entries', headers=bob, json={**base, 'kind': 'event', 'starts_at': '2026-12-01T18:30:00+05:30'})
    assert event.status_code == 201 and event.json()['starts_at'] == '2026-12-01T13:00:00+00:00'
    assert client.post('/admin/api/catalog', headers=alice, json={'kind': 'college', 'name': 'pune college', 'reason': 'Duplicate test'}).status_code == 409
    assert client.get('/community/catalog?kind=college').json()[0]['id'] == ids['college']
    client.put(f'/admin/api/catalog/{ids["college"]}', headers=alice, json={'kind': 'college', 'name': 'Pune college', 'is_active': False, 'reason': 'Archived catalog'})
    assert client.get('/community/catalog?kind=college').json() == []
    assert client.post('/community/entries', headers=alice, json={**base, 'college_id': ids['college']}).status_code == 422


def test_community_private_blocked_and_moderated_entries_stay_private(api):
    client, factory, alice, bob, ids = setup_catalog(api)
    created = client.post('/community/entries', headers=alice, json={'kind': 'opportunity', 'title': 'Pune internship', 'body': 'Apply soon'}).json()
    eid = created['id']
    assert client.get('/users/discovery/search/Pune', headers=bob).json()['opportunities'][0]['id'] == eid
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.get('/community/entries', headers=bob).json() == []
    assert client.get(f'/community/entries/{eid}', headers=bob).status_code == 404
    assert client.get('/users/discovery/search/Pune', headers=bob).json()['opportunities'] == []
    client.post('/users/1/follow', headers=bob); client.put('/safety/follow-requests/2', headers=alice)
    assert client.get(f'/community/entries/{eid}', headers=bob).status_code == 200
    report = client.post('/safety/reports', headers=bob, json={'target_type': 'entry', 'target_id': eid, 'reason': 'Misleading opportunity'})
    assert report.status_code == 201
    assert client.get(f'/admin/api/entries/{eid}', headers=alice).status_code == 200
    assert client.patch(f'/admin/api/entries/{eid}/visibility', headers=alice, json={'hidden': True, 'reason': 'Moderator review'}).status_code == 200
    assert client.get(f'/community/entries/{eid}', headers=bob).status_code == 404
    client.patch(f'/admin/api/entries/{eid}/visibility', headers=alice, json={'hidden': False, 'reason': 'Review completed'})
    client.put('/safety/blocks/2', headers=alice)
    assert client.get(f'/community/entries/{eid}', headers=bob).status_code == 404
    assert client.get('/users/discovery/search/Pune', headers=bob).json()['opportunities'] == []


def test_config_and_subscription_definitions_cannot_enable_charges(api):
    client, factory, alice, bob, ids = setup_catalog(api)
    base = {'kind': 'discussion', 'title': 'Open discussion', 'body': 'Details'}
    eid = client.post('/community/entries', headers=bob, json=base).json()['id']
    config = {'banner_message': 'Community maintenance', 'community_posting_enabled': False, 'reason': 'Maintenance window'}
    assert client.put('/admin/api/config', headers=bob, json=config).status_code == 403
    assert client.put('/admin/api/config', headers=alice, json={**config, 'billing_enabled': True}).status_code == 422
    assert client.put('/admin/api/config', headers=alice, json=config).status_code == 200
    public = client.get('/community/config').json()
    assert public['introductory_registration_free'] is True and public['billing_enabled'] is False
    assert client.post('/community/entries', headers=bob, json=base).status_code == 403
    assert client.post(f'/community/entries/{eid}/replies', headers=bob, json={'body': 'Paused'}).status_code == 403
    plan = {'name': 'Future partner', 'description': 'Not for enrollment', 'amount_minor': 9900, 'interval': 'monthly', 'reason': 'Planning only'}
    assert client.post('/admin/api/plans', headers=alice, json={**plan, 'status': 'active'}).status_code == 422
    assert client.post('/admin/api/plans', headers=alice, json=plan).status_code == 201
    assert client.get('/admin/api/plans', headers=bob).status_code == 403
    assert signup(client, username='business', email='business@example.com', user_type='partner', selected_plan='Future partner').status_code == 200
    with factory() as db:
        business = db.query(User).filter_by(username='business').one()
        assert business.selected_plan == 'free_tier' and not business.is_verified_partner
        assert {'config.update', 'plan.create'}.issubset({row.action for row in db.query(AuditLog).all()})


def test_discovery_overview_and_hidden_college_search_privacy(api):
    client, factory, alice, bob, ids = setup_catalog(api)
    client.put('/users/me', headers=alice, json={'college_name': 'Very Secret College'})
    client.put('/users/me/settings', headers=alice, json={'show_college_public': False})
    assert client.get('/users/discovery/overview', headers=bob).status_code == 200
    result = client.get('/users/discovery/search/Secret', headers=bob)
    assert result.status_code == 200
    assert result.json()['people'] == [] and result.json()['colleges'] == []
    result = client.get('/users/discovery/search/Pune', headers=bob).json()
    assert result['campus_colleges'][0]['id'] == ids['college']
    assert result['places'][0]['id'] == ids['place']
    assert client.get('/users/discovery/search/a', headers=bob).json()['places'] == []


def test_private_saves_are_idempotent_and_recheck_visibility(api):
    client, factory, alice, bob = pair(api)
    eid = client.post('/community/entries', headers=alice, json={
        'kind': 'opportunity', 'title': 'Real internship', 'body': 'Application details'}).json()['id']
    path = f'/community/entries/{eid}/save'
    assert client.put(path, headers=bob).json() == {'is_saved': True}
    assert client.put(path, headers=bob).status_code == 200
    assert client.get('/community/entries?saved_only=true', headers=alice).json() == []
    saved = client.get('/community/entries?saved_only=true', headers=bob).json()
    assert [row['id'] for row in saved] == [eid]
    assert saved[0]['is_saved'] is True
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.get('/community/entries?saved_only=true', headers=bob).json() == []
    assert client.put(path, headers=bob).status_code == 404
    assert client.delete(path, headers=bob).json() == {'is_saved': False}
    assert client.delete(path, headers=bob).status_code == 200
    assert client.put(path).status_code == 401


def test_saved_entries_hide_removed_records_and_paginate(api):
    client, factory, alice, bob = pair(api)
    ids = [client.post('/community/entries', headers=alice, json={
        'kind': 'project', 'title': f'Campus project {i}', 'body': 'Collaboration details'}).json()['id'] for i in range(3)]
    for eid in ids:
        assert client.put(f'/community/entries/{eid}/save', headers=bob).status_code == 200
    first = client.get('/community/entries?saved_only=true&limit=1', headers=bob).json()
    assert first[0]['id'] == ids[-1]
    older = client.get(f'/community/entries?saved_only=true&before_id={ids[-1]}', headers=bob).json()
    assert [row['id'] for row in older] == list(reversed(ids[:-1]))
    client.delete(f'/community/entries/{ids[-1]}', headers=alice)
    assert len(client.get('/community/entries?saved_only=true', headers=bob).json()) == 2


def test_highlights_are_real_current_and_privacy_filtered(api):
    client, factory, alice, bob, ids = setup_catalog(api)
    base = {'kind': 'opportunity', 'title': 'Actual campus role', 'body': 'Details', 'college_id': ids['college']}
    eid = client.post('/community/entries', headers=alice, json=base).json()['id']
    assert client.get('/community/highlights', headers=bob).json()['useful'][0]['id'] == eid
    with factory() as db:
        row = db.get(CommunityEntry, eid)
        row.expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
        db.commit()
    assert client.get('/community/highlights', headers=bob).json()['useful'] == []
    discussion = client.post('/community/entries', headers=alice, json={**base, 'kind': 'discussion'}).json()['id']
    assert client.get('/community/highlights', headers=bob).json()['discussions'][0]['id'] == discussion
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.get('/community/highlights', headers=bob).json()['discussions'] == []


def test_community_reply_alerts_are_targeted_and_hidden_after_removal(api):
    client, factory, alice, bob = pair(api)
    eid = client.post('/community/entries', headers=alice, json={'kind': 'discussion', 'title': 'Campus thread', 'body': 'Details'}).json()['id']
    client.post(f'/community/entries/{eid}/replies', headers=alice, json={'body': 'My own reply'})
    assert client.get('/notifications/', headers=alice).json() == []
    client.post(f'/community/entries/{eid}/replies', headers=bob, json={'body': 'A useful reply'})
    alert = client.get('/notifications/', headers=alice).json()[0]
    assert alert['type'] == 'community_reply' and alert['entry_id'] == eid
    assert client.get('/notifications/unread_count', headers=alice).json()['count'] == 1
    client.delete(f'/community/entries/{eid}', headers=alice)
    assert client.get('/notifications/', headers=alice).json() == []
    assert client.post(f'/notifications/{alert["id"]}/read', headers=alice).status_code == 404


def test_pending_follow_alert_disappears_after_decision(api):
    client, factory, alice, bob = pair(api)
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.post('/users/1/follow', headers=bob).json()['status'] == 'requested'
    assert client.get('/notifications/', headers=alice).json()[0]['type'] == 'follow_request'
    client.delete('/safety/follow-requests/2', headers=alice)
    assert client.get('/notifications/', headers=alice).json() == []


def test_reply_counts_do_not_reveal_blocked_or_suspended_participants(api):
    client, factory, alice, bob = pair(api)
    eid = client.post('/community/entries', headers=alice, json={'kind': 'discussion', 'title': 'Campus question', 'body': 'Details'}).json()['id']
    client.post(f'/community/entries/{eid}/replies', headers=bob, json={'body': 'Reply'})
    assert client.get(f'/community/entries/{eid}', headers=alice).json()['reply_count'] == 1
    with factory() as db:
        db.get(User, 2).is_active = False; db.commit()
    assert client.get(f'/community/entries/{eid}', headers=alice).json()['reply_count'] == 0
    with factory() as db:
        db.get(User, 2).is_active = True; db.commit()
    assert client.put('/safety/blocks/2', headers=alice).status_code == 200
    assert client.get(f'/community/entries/{eid}', headers=alice).json()['reply_count'] == 0
    assert client.get(f'/community/entries/{eid}/replies', headers=alice).json() == []


def test_discovery_search_returns_visible_matching_posts_only(api):
    from test_security_foundation import pair

    client, _, alice, bob = pair(api)
    public = client.post('/posts', headers=alice, json={'content': 'Build the WSON atlas #mapping'}).json()
    query = '/users/discovery/search/atlas'
    assert client.get(query, headers=bob).json()['posts'] == [
        {'id': public['id'], 'content': public['content']},
    ]
    assert client.get('/users/discovery/search/%23mapping', headers=bob).json()['topics'][0]['name'] == '#mapping'
    client.put('/safety/blocks/1', headers=bob)
    assert client.get(query, headers=bob).json()['posts'] == []
